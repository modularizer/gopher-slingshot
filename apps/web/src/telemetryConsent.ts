/** Anonymous gameplay counts are on by default; a choice to turn them off is saved locally. */
import { takeRecoveryCounts } from "./telemetry/recoveryCounts";

const key = "gopher-public-telemetry";
const listeners = new Set<() => void>();

function savedPreference(): boolean {
  try {
    const stored = globalThis.localStorage.getItem(key);
    return stored === null || stored === "1";
  } catch {
    // If choices cannot be read or saved, do not send by default.
    return false;
  }
}

let enabled = savedPreference();

export function telemetryEnabled(): boolean {
  return enabled;
}

function applyPreference(value: boolean): void {
  if (!value) takeRecoveryCounts();
  if (enabled === value) return;
  enabled = value;
  for (const listener of listeners) listener();
}

export function setTelemetryConsent(value: boolean): void {
  try {
    globalThis.localStorage.setItem(key, value ? "1" : "0");
    if (!value) globalThis.localStorage.removeItem("gopher-pending-boot-failure-v1");
  } catch {
    // Choice is still applied to the current document.
  }
  applyPreference(value);
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.storageArea === localStorage && (event.key === key || event.key === null)) {
      applyPreference(savedPreference());
    }
  });
}

export function subscribeTelemetryConsent(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
