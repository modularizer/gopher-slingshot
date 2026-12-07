/** Foreground timing never counts background intervals and rounds away sub-100ms noise. */
import { describe, expect, it } from "vitest";
import { trackElapsed } from "./elapsedTelemetry";

describe("telemetry elapsed and visible clocks", () => {
  it("excludes hidden periods without losing elapsed time", () => {
    const timer = trackElapsed(1_000, true);
    timer.update(2_850, false);
    timer.update(8_000, true);
    expect(timer.sample(9_000)).toEqual({ elapsedMs: 8_000, visibleMs: 2_900 });
    expect(timer.sample(9_400)).toEqual({ elapsedMs: 8_400, visibleMs: 3_300 });
  });
  it("bounds a long-running hidden tab without calling it visible", () => {
    const timer = trackElapsed(1_000, false);
    expect(timer.sample(30_000_000)).toEqual({ elapsedMs: 1_800_000, visibleMs: 0 });
  });
});
