/** Open video only from lobby setup; idle the track until an active camera view takes it. */
import { useEffect, useMemo, useRef, useState } from "react";
import type { LobbyCamera } from "./useCameraFeed";

export function useLobbyCamera(eligible: boolean) {
  const [stream, setStream] = useState<MediaStream>();
  const live = useRef<MediaStream | undefined>(undefined);
  const approval = useRef(false);
  const inFlight = useRef(false);
  const leases = useRef(0);
  const generation = useRef(0);
  const canOpen = useRef(eligible);
  canOpen.current = eligible;

  function stop(): void {
    generation.current++;
    for (const track of live.current?.getTracks() ?? []) track.stop();
    live.current = undefined;
    inFlight.current = false;
    leases.current = 0;
  }

  useEffect(() => {
    if (!eligible) {
      approval.current = false;
      setStream(undefined);
    }
    return stop;
  }, [eligible]);

  function allowed(requestGeneration: number): boolean {
    return requestGeneration === generation.current && canOpen.current;
  }

  function waitingForPermission(): boolean {
    return inFlight.current || approval.current;
  }

  async function request(): Promise<void> {
    const devices = Reflect.get(navigator, "mediaDevices") as MediaDevices | undefined;
    if (!canOpen.current || !devices || waitingForPermission()) return;
    approval.current = true;
    inFlight.current = true;
    const requestGeneration = generation.current;
    try {
      const opened = await devices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      if (!allowed(requestGeneration)) {
        for (const track of opened.getTracks()) track.stop();
        return;
      }
      for (const track of opened.getVideoTracks()) track.enabled = false;
      live.current = opened;
      setStream(opened);
    } catch {
      // Permission refused: keeping approval marked prevents surprise retries in this room.
      if (requestGeneration === generation.current) setStream(undefined);
    } finally {
      if (requestGeneration === generation.current) inFlight.current = false;
    }
  }

  const camera = useMemo<LobbyCamera>(
    () => ({
      stream: eligible ? stream : undefined,
      acquire() {
        const current = live.current;
        if (!current || !eligible) return () => undefined;
        leases.current++;
        for (const track of current.getVideoTracks()) track.enabled = true;
        return () => {
          if (live.current !== current || --leases.current > 0) return;
          for (const track of current.getVideoTracks()) track.enabled = false;
        };
      },
    }),
    [eligible, stream],
  );
  return { camera, request };
}
