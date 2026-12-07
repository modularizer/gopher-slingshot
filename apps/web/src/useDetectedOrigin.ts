/** Get a device fix for a location-based lobby, with retry after refusal or timeout. */
import { useEffect, useRef, useState } from "react";
import { readDeviceOrigin } from "./deviceOrigin";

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
      choose(result.place.id);
      setLocated(true);
      setStatus("");
    } catch (error) {
      if (attempt.signal.aborted) return;
      setFailed(true);
      setStatus(error instanceof Error ? error.message : "Location unavailable.");
    } finally {
      pending.current = undefined;
      if (!attempt.signal.aborted) setLocating(false);
    }
  }
  return { locate, located, locating, failed, status };
}
