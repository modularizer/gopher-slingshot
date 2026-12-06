/** Public telemetry is off unless this browser chooses to contribute. */
const key = "gopher-public-telemetry";
const listeners = new Set<() => void>();

function savedConsent(): boolean {
  try {
    return globalThis.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

let optedIn = savedConsent();

export function telemetryOptedIn(): boolean {
  return optedIn;
}

export function setTelemetryConsent(value: boolean): void {
  if (optedIn === value) return;
  optedIn = value;
  try {
    if (value) globalThis.localStorage.setItem(key, "1");
    else globalThis.localStorage.removeItem(key);
  } catch {
    // Choice is still applied to the current document.
  }
  for (const listener of listeners) listener();
}

export function subscribeTelemetryConsent(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
