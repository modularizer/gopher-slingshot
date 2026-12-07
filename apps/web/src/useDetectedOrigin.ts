/** Get a device fix for a location-based lobby, with retry after refusal or timeout. */
import { useEffect, useRef, useState } from "react";
import { notePrivateFailure, type PrivateFailure } from "./telemetry/privateHistory";
import { readDeviceOrigin } from "./deviceOrigin";

function locationTelemetry(error: unknown): PrivateFailure {
  const message = error instanceof Error ? error.message : "";
  if (message.startsWith("Location permission denied")) return "permission.location.denied";
  if (message.startsWith("Location didn’t come through") || message.startsWith("No location fix"))
    return "permission.location.timeout";
  if (message.startsWith("This browser cannot")) return "permission.location.unsupported";
  return "permission.location.unavailable";
}

export function useDetectedOrigin(choose: (originId: string) => void) {
  const pending = useRef<AbortController | undefined>(undefined);
  useEffect(() => {
    return () => {
      pending.current?.abort();
    };
  }, []);
  const [locating, setLocating] = useState(false);
  const [status, setStatus] = useState("");
  const [failed, setFailed] = useState(false);
  const [located, setLocated] = useState(false);
  async function locate(): Promise<void> {
    if (pending.current) return;
    const attempt = new AbortController();
    pending.current = attempt;
    notePrivateFailure("permission.location.requested");
    setLocating(true);
    setFailed(false);
    setStatus("Finding your location…");
    try {
      const result = await readDeviceOrigin({
        signal: attempt.signal,
        cancellable: true,
        // If the high-accuracy fix stalled, let the browser use a quicker estimate on retry.
        standardAccuracy: failed,
      });
      notePrivateFailure("permission.location.granted");
      choose(result.place.id);
      setLocated(true);
      setStatus("");
    } catch (error) {
      if (attempt.signal.aborted) return;
      notePrivateFailure(locationTelemetry(error));
      setFailed(true);
      setStatus(error instanceof Error ? error.message : "Location unavailable.");
    } finally {
      pending.current = undefined;
      if (!attempt.signal.aborted) setLocating(false);
    }
  }
  return { locate, located, locating, failed, status };
}
