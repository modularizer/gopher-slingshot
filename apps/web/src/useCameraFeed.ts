/** The rear camera as a live background for aiming. It stays on this device: nothing is recorded or sent. */
import { useEffect, useState } from "react";

export function useCameraFeed(enabled: boolean): MediaStream | undefined {
  const [stream, setStream] = useState<MediaStream>();
  useEffect(() => {
    const devices = Reflect.get(navigator, "mediaDevices") as MediaDevices | undefined;
    if (!enabled || !devices) return;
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
      () => undefined,
    );
    return () => {
      canceled = true;
      for (const track of live?.getTracks() ?? []) track.stop();
      setStream(undefined);
    };
  }, [enabled]);
  return stream;
}
