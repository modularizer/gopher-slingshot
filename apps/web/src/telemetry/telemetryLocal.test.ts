/** The collector persists aggregate counts only, even if local data was modified. */
import { describe, expect, it } from "vitest";
import { saveCollectorTotals, savedCollectorTotals } from "./telemetryLocal";
import { addTelemetryCount, emptyTelemetryTotals, maxTelemetryCount } from "./telemetryTotals";

describe("local collector totals", () => {
  it("round-trips the counters and resets to zeros without saving raw packet data", () => {
    let saved: string | null = null;
    const storage = {
      getItem: () => saved,
      setItem: (_name: string, value: string) => {
        saved = value;
      },
    };
    const total = addTelemetryCount(emptyTelemetryTotals(), "screen.lobby");
    saveCollectorTotals(total, storage);
    expect(savedCollectorTotals(storage)["screen.lobby"]).toBe(1);
    saved = JSON.stringify({
      "screen.lobby": 0.5,
      "screen.aim": maxTelemetryCount + 999,
      "error.network": 3,
      other: { room: "ignored", location: [1, 2] },
    });
    const restored = savedCollectorTotals(storage);
    expect(restored["screen.lobby"]).toBe(0);
    expect(restored["screen.aim"]).toBe(maxTelemetryCount);
    expect(restored["error.network"]).toBe(3);
    expect(restored).not.toHaveProperty("other");
    saveCollectorTotals(emptyTelemetryTotals(), storage);
    expect(Object.values(savedCollectorTotals(storage)).every((count) => count === 0)).toBe(true);
  });

  it("ignores inaccessible, corrupt and oversized local records", () => {
    const blocked = {
      getItem: () => {
        throw new Error("Blocked");
      },
      setItem: () => {
        throw new Error("Blocked");
      },
    };
    expect(savedCollectorTotals(blocked)).toEqual(emptyTelemetryTotals());
    expect(() => {
      saveCollectorTotals(emptyTelemetryTotals(), blocked);
    }).not.toThrow();
    for (const raw of ["no-json", "[]", " ".repeat(5000) + '{"screen.home":1}']) {
      const storage = { getItem: () => raw, setItem: () => undefined };
      expect(savedCollectorTotals(storage)).toEqual(emptyTelemetryTotals());
    }
  });
});
