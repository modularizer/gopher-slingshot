/** Reload-resume storage: round trips, expiry and rejection of malformed saves. */
import { describe, expect, it, vi } from "vitest";
import { isRecord, readSnapshot, writeSnapshot } from "./sessionSnapshot";

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => {
      data.clear();
    },
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  };
}
const anything = (value: unknown): value is Record<string, unknown> => isRecord(value);

describe("session snapshots", () => {
  it("round-trips non-finite numbers that JSON would turn into null", () => {
    const storage = memory();
    writeSnapshot(storage, "k", { range: Infinity, low: -Infinity, bad: NaN, ok: 2 });
    const value = readSnapshot(storage, "k", 1000, anything);
    expect(value?.range).toBe(Infinity);
    expect(value?.low).toBe(-Infinity);
    expect(value?.bad).toBeNaN();
    expect(value?.ok).toBe(2);
  });

  it("expires old saves and rejects shapes the caller does not accept", () => {
    const storage = memory();
    vi.useFakeTimers();
    writeSnapshot(storage, "k", { a: 1 });
    expect(readSnapshot(storage, "k", 1000, (v): v is number => typeof v === "number")).toBe(
      undefined,
    );
    vi.advanceTimersByTime(2000);
    expect(readSnapshot(storage, "k", 1000, anything)).toBe(undefined);
    vi.useRealTimers();
  });

  it("treats corrupt storage as no save", () => {
    const storage = memory();
    storage.setItem("k", "{not json");
    expect(readSnapshot(storage, "k", 1000, anything)).toBe(undefined);
  });
});
