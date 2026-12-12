/** Device-local play and update preferences, shared with the service worker through Cache Storage. */
import { useSyncExternalStore } from "react";

interface OfflinePreferences {
  offline: boolean;
  allowUpdates: boolean;
}
const key = "gopher.offline-play.v1";
const listeners = new Set<() => void>();
// This cache is deliberately outside the worker's versioned "gopher-" build prefix.
const preferenceCache = "gopherslingshot-preferences-v1";
const preferenceEntry = "__game-update-preference";
let pendingWrite: Promise<void> | undefined;

function read(): OfflinePreferences {
  try {
    const value = JSON.parse(
      localStorage.getItem(key) ?? "null",
    ) as Partial<OfflinePreferences> | null;
    return { offline: value?.offline === true, allowUpdates: value?.allowUpdates !== false };
  } catch {
    return { offline: false, allowUpdates: true };
  }
}
let preferences = read();
const snapshot = () => preferences;
export const offlineOnly = (): boolean => preferences.offline;
export const gameUpdatesAllowed = (): boolean => !preferences.offline || preferences.allowUpdates;

export function subscribeOfflinePlay(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useOfflinePlay = (): OfflinePreferences =>
  useSyncExternalStore(subscribeOfflinePlay, snapshot);

function persistWorkerPreference(): void {
  if (typeof caches === "undefined") return;
  const value = gameUpdatesAllowed() ? "allow" : "pause";
  const path = new URL(import.meta.env.BASE_URL + preferenceEntry, location.href);
  const write = (pendingWrite ?? Promise.resolve())
    .then(async () => {
      const cache = await caches.open(preferenceCache);
      await cache.put(path, new Response(value));
    })
    .catch(() => {
      // Page-side checks remain paused even if this browser restricts Cache Storage.
    });
  pendingWrite = write;
  void write.then(() => {
    if (pendingWrite === write) pendingWrite = undefined;
  });
}

/** Wait before restarting checks so the worker reads the same preference as the page. */
export function afterUpdatePreferenceWrite(run: () => void): void {
  if (pendingWrite) void pendingWrite.then(run);
  else run();
}

export function syncUpdatePreference(): void {
  persistWorkerPreference();
}

function replace(next: OfflinePreferences): void {
  if (next.offline === preferences.offline && next.allowUpdates === preferences.allowUpdates)
    return;
  preferences = next;
  persistWorkerPreference();
  for (const listener of listeners) listener();
}

export function changeOfflinePlay(next: Partial<OfflinePreferences>): void {
  const offline = next.offline ?? preferences.offline;
  // Remember a user's offline choice, but ignore attempts to change it from online play.
  const allowUpdates = offline
    ? (next.allowUpdates ?? preferences.allowUpdates)
    : preferences.allowUpdates;
  const value = { offline, allowUpdates };
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The switch still applies in this tab if storage is disabled.
  }
  replace(value);
}

if (typeof window !== "undefined")
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) replace(read());
  });
