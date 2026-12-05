/** The rear camera as a live background for aiming. It stays on this device: nothing is recorded or sent. */
import { useEffect, useState } from "react";

export function useCameraFeed(enabled: boolean): MediaStream | undefined {
  return useCameraAttempt(enabled).stream;
}

/** The camera stream, plus whether opening it was refused or is not possible on this device. */
export function useCameraAttempt(enabled: boolean): {
  stream: MediaStream | undefined;
  failed: boolean;
} {
  const [stream, setStream] = useState<MediaStream>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const devices = Reflect.get(navigator, "mediaDevices") as MediaDevices | undefined;
    // A refusal stays on record while the camera is merely paused, so the scene doesn't flap.
    if (!enabled) return;
    setFailed(false);
    if (!devices) {
      setFailed(true);
      return;
    }
    let canceled = false;
    let live: MediaStream | undefined;
    devices.getUserMedia({ video: { facingMode: "environment" }, audio: false }).then(
      (opened) => {
        if (canceled) {
          for (const track of opened.getTracks()) track.stop();
          return;
        }
        live = opened;
        setStream(opened);
      },
      () => {
        if (!canceled) setFailed(true);
      },
    );
    return () => {
      canceled = true;
      for (const track of live?.getTracks() ?? []) track.stop();
      setStream(undefined);
    };
  }, [enabled]);
  return { stream, failed };
}
