/** Get a device fix for a location-based lobby, with retry after refusal or timeout. */
import { useRef, useState } from "react";
import { readDeviceOrigin } from "./deviceOrigin";

export function useDetectedOrigin(choose: (originId: string) => void) {
  const pending = useRef(false);
  const [locating, setLocating] = useState(false);
  const [status, setStatus] = useState("");
  const [failed, setFailed] = useState(false);
  const [located, setLocated] = useState(false);
  async function locate(): Promise<void> {
    if (pending.current) return;
    pending.current = true;
    setLocating(true);
    setFailed(false);
    setStatus("Finding your location…");
    try {
      choose((await readDeviceOrigin()).place.id);
      setLocated(true);
      setStatus("");
    } catch (error) {
      setFailed(true);
      setStatus(error instanceof Error ? error.message : "Location unavailable.");
    } finally {
      pending.current = false;
      setLocating(false);
    }
  }
  return { locate, located, locating, failed, status };
}
