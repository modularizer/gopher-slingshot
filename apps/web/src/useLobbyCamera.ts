/** Keep the phone camera pinned to lobby setup and a player's own live aim view. */
import { useEffect, useMemo, useRef, useState } from "react";
import type { LobbyCamera } from "./useCameraFeed";
import { startTelemetryTiming } from "./telemetry/elapsedTelemetry";
import { notePrivateCameraFailure } from "./telemetry/privateHistory";
import { cameraPermissionIssue, type PermissionIssue } from "./devicePermissionRecovery";
import { queryPermission } from "./permissionStatus";

function stopTracks(stream: MediaStream | undefined): void {
  for (const track of stream?.getTracks() ?? []) track.stop();
}

function liveVideo(stream: MediaStream): boolean {
  return stream.getVideoTracks().some((track) => track.readyState === "live");
}

export function useLobbyCamera(eligible: boolean, openNow: boolean) {
  const [stream, setStream] = useState<MediaStream>();
  const [status, setStatus] = useState<"idle" | "opening" | "unavailable">("idle");
  const [issue, setIssue] = useState<PermissionIssue>();
  const authorized = useRef(false);
  const live = useRef<MediaStream | undefined>(undefined);
  const failed = useRef(false);
  const inFlight = useRef(false);
  const leases = useRef(0);
  const generation = useRef(0);
  const policy = useRef({ eligible, openNow });
  policy.current = { eligible, openNow };
  const refresh = useRef<() => void>(() => undefined);

  function stop(): void {
    generation.current++;
    stopTracks(live.current);
    live.current = undefined;
    inFlight.current = false;
    leases.current = 0;
  }

  useEffect(() => {
    if (!eligible) {
      failed.current = false;
      setStream(undefined);
      setStatus("idle");
      setIssue(undefined);
    }
    return stop;
  }, [eligible]);

  function allowed(ticket: number): boolean {
    return ticket === generation.current && policy.current.eligible;
  }

  function mayOpen(ticket: number): boolean {
    return allowed(ticket) && policy.current.openNow && !document.hidden;
  }

  async function canResume(ticket: number): Promise<boolean> {
    // Automatic resume must never open a first-time prompt. Explicit taps keep their gesture.
    const permission = (await queryPermission("camera"))?.state;
    const reusable = permission === undefined && authorized.current && !failed.current;
    return (permission === "granted" || reusable) && mayOpen(ticket);
  }

  function availableDevices(): MediaDevices | undefined {
    if (!canRequest()) return;
    return navigator.mediaDevices;
  }

  function reserveCamera(ticket: number): boolean {
    // Focus, pageshow and visibility can all resume after the same permission query.
    // Recheck and reserve the camera without yielding between the two operations.
    if (!mayOpen(ticket) || !canRequest()) return false;
    inFlight.current = true;
    return true;
  }

  async function request(explicit = false): Promise<void> {
    const devices = availableDevices();
    if (!devices) return;
    const ticket = generation.current;
    if (!explicit && !(await canResume(ticket))) return;
    if (!reserveCamera(ticket)) return;
    const timing = startTelemetryTiming("permission.camera");
    const pending = timing
      ? window.setTimeout(() => {
          timing.sample("pending");
        }, 15_000)
      : 0;
    try {
      setStatus("opening");
      setIssue(undefined);
      const opened = await devices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 1280, max: 1280 },
          height: { ideal: 720, max: 720 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });
      finishCameraTiming(timing, allowed(ticket), opened);
      accept(opened, ticket);
    } catch (error) {
      const issue = cameraPermissionIssue(error);
      finishCameraTiming(timing, allowed(ticket), undefined, issue);
      if (allowed(ticket)) {
        failed.current = true;
        authorized.current = false;
        setStatus("unavailable");
        setIssue(issue);
        notePrivateCameraFailure(issue);
      }
    } finally {
      window.clearTimeout(pending);
      if (ticket === generation.current) inFlight.current = false;
    }
  }

  function accept(opened: MediaStream, ticket: number): void {
    if (!allowed(ticket) || !liveVideo(opened)) {
      stopTracks(opened);
      if (allowed(ticket)) {
        setStatus("unavailable");
        setIssue("no-camera");
        notePrivateCameraFailure("no-camera");
      }
      return;
    }
    failed.current = false;
    authorized.current = true;
    setStatus("idle");
    live.current = opened;
    setEnabled(opened, false);
    setStream(opened);
  }

  function canRequest(): boolean {
    return (
      policy.current.eligible &&
      policy.current.openNow &&
      !document.hidden &&
      !inFlight.current &&
      !live.current
    );
  }

  refresh.current = () => {
    const current = live.current;
    if (current && !liveVideo(current)) {
      stop();
      setStream(undefined);
      setStatus("idle");
    } else if (current) {
      setEnabled(current, leases.current > 0 && !document.hidden);
    }
    void request();
  };

  useEffect(() => {
    if (!eligible) return;
    const resume = (): void => {
      refresh.current();
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);
    window.addEventListener("focus", resume);
    const tracks = stream?.getVideoTracks() ?? [];
    for (const track of tracks) track.addEventListener("ended", resume);
    resume();
    return () => {
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("focus", resume);
      for (const track of tracks) track.removeEventListener("ended", resume);
    };
  }, [eligible, openNow, stream]);

  const camera = useMemo<LobbyCamera>(
    () => ({
      stream: eligible ? stream : undefined,
      acquire() {
        const current = live.current;
        if (!current || !eligible) return () => undefined;
        leases.current++;
        setEnabled(current, !document.hidden);
        return () => {
          if (live.current !== current || --leases.current > 0) return;
          setEnabled(current, false);
        };
      },
    }),
    [eligible, stream],
  );
  return { camera, status, issue, enable: () => void request(true) };
}

function finishCameraTiming(
  timing: ReturnType<typeof startTelemetryTiming>,
  authorized: boolean,
  stream: MediaStream | undefined,
  error?: PermissionIssue,
): void {
  if (!authorized) return timing?.finish("cancelled");
  const outcome = stream && liveVideo(stream) ? "granted" : (error ?? "no-camera");
  timing?.finish(outcome);
}

function setEnabled(stream: MediaStream, enabled: boolean): void {
  for (const track of stream.getVideoTracks()) track.enabled = enabled;
}
