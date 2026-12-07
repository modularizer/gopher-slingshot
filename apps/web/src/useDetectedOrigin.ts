/** Get a device fix for a location-based lobby, with retry after refusal or timeout. */
import { useEffect, useRef, useState } from "react";
import { startTelemetryTiming } from "./telemetry/elapsedTelemetry";
import { notePrivateFailure } from "./telemetry/privateHistory";
import { resolvePrivateInstallArea } from "./telemetry/installArea";
import { readDeviceOrigin } from "./deviceOrigin";

function locationTelemetry(error: unknown): "denied" | "timeout" | "unsupported" | "unavailable" {
  const message = error instanceof Error ? error.message : "";
  if (message.startsWith("Location permission denied")) return "denied";
  if (message.startsWith("Location didn’t come through") || message.startsWith("No location fix"))
    return "timeout";
  if (message.startsWith("This browser cannot")) return "unsupported";
  return "unavailable";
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
    const timing = startTelemetryTiming("permission.location");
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
      timing?.finish("granted");
      notePrivateFailure("permission.location.granted");
      const { latitudeDeg, longitudeDeg } = result.place.point;
      void resolvePrivateInstallArea(latitudeDeg, longitudeDeg, result.accuracyMeters).then(
        (changed) => {
          if (changed && !document.hidden) notePrivateFailure("session.visible");
        },
      );
      choose(result.place.id);
      setLocated(true);
      setStatus("");
    } catch (error) {
      if (attempt.signal.aborted) {
        timing?.finish("cancelled");
        return;
      }
      const failure = locationTelemetry(error);
      timing?.finish(failure);
      notePrivateFailure(`permission.location.${failure}`);
      setFailed(true);
      setStatus(error instanceof Error ? error.message : "Location unavailable.");
    } finally {
      pending.current = undefined;
      if (!attempt.signal.aborted) setLocating(false);
    }
  }
  return { locate, located, locating, failed, status };
}
