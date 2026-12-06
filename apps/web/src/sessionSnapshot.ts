/** Small versioned browser-storage snapshots that let a reload resume a live game. */
import type { TabStorage } from "./tabStorage";

const NON_FINITE = "$nonFinite";

function encode(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    typeof item === "number" && !Number.isFinite(item) ? { [NON_FINITE]: String(item) } : item,
  );
}

function decode(text: string): unknown {
  return JSON.parse(text, (_key, item: unknown) => {
    if (typeof item !== "object" || item === null || !(NON_FINITE in item)) return item;
    const kind = (item as Record<string, unknown>)[NON_FINITE];
    return kind === "Infinity" ? Infinity : kind === "-Infinity" ? -Infinity : NaN;
  });
}

export function writeSnapshot(storage: TabStorage, key: string, value: unknown): void {
  try {
    storage.setItem(key, encode({ at: Date.now(), value }));
  } catch {
    // Storage may be full or blocked; the game keeps running in memory.
  }
}

export function clearSnapshot(storage: TabStorage, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

export function readSnapshot<T>(
  storage: TabStorage,
  key: string,
  maxAgeMs: number,
  accept: (value: unknown) => value is T,
): T | undefined {
  try {
    const raw = storage.getItem(key);
    if (raw === null) return undefined;
    const envelope = decode(raw) as { at?: unknown; value?: unknown } | null;
    if (typeof envelope?.at !== "number" || Date.now() - envelope.at > maxAgeMs) return undefined;
    return accept(envelope.value) ? envelope.value : undefined;
  } catch {
    return undefined;
  }
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
