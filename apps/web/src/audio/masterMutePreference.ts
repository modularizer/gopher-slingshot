/** Master mute is a separate local preference; it never changes channel settings. */
const key = "gopher.audio.muted";
const listeners = new Set<() => void>();

function readMute(): boolean {
  try {
    return globalThis.localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

let muted = readMute();

export function masterMuted(): boolean {
  return muted;
}

export function subscribeMasterMute(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setMasterMutePreference(value: boolean): void {
  if (muted === value) return;
  muted = value;
  try {
    globalThis.localStorage.setItem(key, String(value));
  } catch {
    // The toggle still applies for this visit without local storage.
  }
  for (const listener of listeners) listener();
}
