/** Manage a short-lived county lookup; keep only the coarse Census code on the app thread. */
import { subscribeTelemetryConsent, telemetryEnabled } from "../telemetryConsent";
import { pinnedOwnerConfigured } from "../feedback/ownerEnvelope";
import { displacedInstallReading } from "./installAreaDisplacement";
import { validReading } from "./installAreaGeometry";

const areaKey = "gopher-private-obfuscated-install-area-v1";
const areaCode = /^(?:[0-9]{2}|[0-9]{5})$/u;

let current: string | undefined;
let cancelLookup: (() => void) | undefined;
let measurement = 0;
export const privateInstallArea = (): string | undefined =>
  telemetryEnabled() ? current : undefined;

subscribeTelemetryConsent(() => {
  if (telemetryEnabled()) return;
  measurement++;
  cancelLookup?.();
  current = undefined;
});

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
      if (cancelLookup === cancel) cancelLookup = undefined;
      worker.terminate();
      resolve(data);
    };
    const cancel = (): void => {
      finish(undefined);
    };
    const timer = setTimeout(cancel, 12_000);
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

function savedInstallArea(candidate?: string): string | undefined {
  try {
    const storage = globalThis.localStorage;
    const saved = storage.getItem(areaKey);
    if (saved !== null) return areaCode.test(saved) ? saved : undefined;
    if (candidate === undefined) return undefined;
    storage.setItem(areaKey, candidate);
    const committed = storage.getItem(areaKey);
    return committed !== null && areaCode.test(committed) ? committed : undefined;
  } catch {
    return undefined;
  }
}

/** A first-writer lock prevents two fresh tabs reporting different install areas. */
async function retainInstallArea(area: string, request: number): Promise<string | undefined> {
  try {
    return await navigator.locks.request(areaKey, () =>
      request === measurement && telemetryEnabled() ? savedInstallArea(area) : undefined,
    );
  } catch {
    return undefined;
  }
}

async function resolveDisplacedArea(
  latitude: number,
  longitude: number,
  accuracy: number,
): Promise<string | undefined> {
  if (typeof Worker !== "function") return undefined;
  const reading = displacedInstallReading(latitude, longitude, accuracy);
  if (!reading) return undefined;
  const request = ++measurement;
  const area = await lookup(...reading);
  if (typeof area !== "string" || !areaCode.test(area)) return undefined;
  const retained = await retainInstallArea(area, request);
  return request === measurement ? retained : undefined;
}

export async function resolvePrivateInstallArea(
  latitude: number,
  longitude: number,
  accuracy: number,
): Promise<boolean> {
  if (!pinnedOwnerConfigured || !telemetryEnabled() || current || cancelLookup) return false;
  if (!validReading(latitude, longitude, accuracy)) return false;
  const next = savedInstallArea() ?? (await resolveDisplacedArea(latitude, longitude, accuracy));
  if (!telemetryEnabled() || current || !next) return false;
  current = next;
  return true;
}
