/** Get a device fix only from explicit lobby setup, while keeping the preset on refusal. */
import { useRef, useState } from "react";
import { LocationDeniedError, readDeviceOrigin } from "./deviceOrigin";

export function useDetectedOrigin(choose: (originId: string) => void) {
  const pending = useRef(false);
  const [status, setStatus] = useState("");
  const [denied, setDenied] = useState(false);
  async function locate(): Promise<void> {
    if (pending.current) return;
    pending.current = true;
    setStatus("Finding your location…");
    try {
      choose((await readDeviceOrigin()).place.id);
      setStatus("");
    } catch (error) {
      // A refusal is shown on the button itself, not as a message.
      const refused = error instanceof LocationDeniedError;
      setDenied(refused);
      setStatus(refused ? "" : error instanceof Error ? error.message : "Location unavailable.");
    } finally {
      pending.current = false;
    }
  }
  return { locate, status, denied };
}
