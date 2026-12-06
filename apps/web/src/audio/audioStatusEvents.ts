/** Low-frequency notifications for device readiness; not tied to animation or audio frames. */
import { masterMuted } from "./masterMutePreference";

const listeners = new Set<() => void>();

export function subscribeAudioStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function reportAudioStatus(): void {
  for (const listener of listeners) listener();
}

export function currentAudioStatus(enabled: boolean, running: boolean) {
  if (masterMuted()) return "Muted";
  if (!enabled) return "Off";
  return running ? "Ready" : "Tap to enable";
}
