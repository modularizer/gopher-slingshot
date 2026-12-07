/** Manage a short-lived county lookup; keep only the coarse Census code on the app thread. */
import { subscribeTelemetryConsent, telemetryEnabled } from "../telemetryConsent";
import { pinnedOwnerConfigured } from "../feedback/ownerEnvelope";
import { validReading } from "./installAreaGeometry";

let current: string | undefined;
let cancelLookup: (() => void) | undefined;
let measurement = 0;
export const privateInstallArea = (): string | undefined => current;

function lookup(latitude: number, longitude: number, accuracy: number): Promise<unknown> {
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("./installArea.worker.ts", import.meta.url), { type: "module" });
    } catch {
      resolve(undefined);
      return;
    }
    let terminated = false;
    const finish = (data: unknown): void => {
      if (terminated) return;
      terminated = true;
      clearTimeout(timer);
      stopConsent();
      if (cancelLookup === cancel) cancelLookup = undefined;
      worker.terminate();
      resolve(data);
    };
    const cancel = (): void => {
      finish(undefined);
    };
    const timer = setTimeout(cancel, 12_000);
    const stopConsent = subscribeTelemetryConsent(() => {
      if (!telemetryEnabled()) cancel();
    });
    cancelLookup = cancel;
    worker.onmessage = ({ data }: MessageEvent<unknown>) => {
      finish(data);
    };
    worker.onerror = cancel;
    worker.onmessageerror = cancel;
    try {
      worker.postMessage([latitude, longitude, accuracy]);
    } catch {
      cancel();
    }
  });
}

function allowedToResolve(): boolean {
  return pinnedOwnerConfigured && telemetryEnabled() && typeof Worker === "function";
}

export async function resolvePrivateInstallArea(
  latitude: number,
  longitude: number,
  accuracy: number,
): Promise<boolean> {
  if (!allowedToResolve()) return false;
  const request = ++measurement;
  cancelLookup?.();
  const area = validReading(latitude, longitude, accuracy)
    ? await lookup(latitude, longitude, accuracy)
    : undefined;
  if (request !== measurement || !telemetryEnabled()) return false;
  const next = typeof area === "string" && /^(?:[0-9]{2}|[0-9]{5})$/.test(area) ? area : undefined;
  if (current === next) return false;
  current = next;
  return true;
}
