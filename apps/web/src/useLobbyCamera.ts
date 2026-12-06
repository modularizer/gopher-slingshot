/** Keep the phone camera pinned to lobby setup and a player's own live aim view. */
import { useEffect, useMemo, useRef, useState } from "react";
import type { LobbyCamera } from "./useCameraFeed";

function stopTracks(stream: MediaStream | undefined): void {
  for (const track of stream?.getTracks() ?? []) track.stop();
}

function liveVideo(stream: MediaStream): boolean {
  return stream.getVideoTracks().some((track) => track.readyState === "live");
}

async function hasCameraPermission(): Promise<boolean> {
  try {
    const permission = await navigator.permissions.query({ name: "camera" });
    return permission.state === "granted";
  } catch {
    // Some browsers don't expose the camera permission state.
    return false;
  }
}

export function useLobbyCamera(eligible: boolean, openNow: boolean): LobbyCamera {
  const [stream, setStream] = useState<MediaStream>();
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
    }
    return stop;
  }, [eligible]);

  function allowed(ticket: number): boolean {
    return ticket === generation.current && policy.current.eligible;
  }

  function mayOpen(ticket: number): boolean {
    return allowed(ticket) && policy.current.openNow && !document.hidden;
  }

  async function request(): Promise<void> {
    const devices = Reflect.get(navigator, "mediaDevices") as MediaDevices | undefined;
    if (!canRequest() || !devices) return;
    inFlight.current = true;
    const ticket = generation.current;
    try {
      // Don't reprompt after refusal. Returning from browser settings can make a grant available.
      if (failed.current && !(await hasCameraPermission())) return;
      if (!mayOpen(ticket)) return;
      const opened = await devices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 1280, max: 1280 },
          height: { ideal: 720, max: 720 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });
      accept(opened, ticket);
    } catch {
      if (allowed(ticket)) failed.current = true;
    } finally {
      if (ticket === generation.current) inFlight.current = false;
    }
  }

  function accept(opened: MediaStream, ticket: number): void {
    if (!allowed(ticket) || !liveVideo(opened)) {
      stopTracks(opened);
      return;
    }
    failed.current = false;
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
    const tracks = stream?.getVideoTracks() ?? [];
    for (const track of tracks) track.addEventListener("ended", resume);
    resume();
    return () => {
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
      for (const track of tracks) track.removeEventListener("ended", resume);
    };
  }, [eligible, openNow, stream]);

  return useMemo<LobbyCamera>(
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
}

function setEnabled(stream: MediaStream, enabled: boolean): void {
  for (const track of stream.getVideoTracks()) track.enabled = enabled;
}
