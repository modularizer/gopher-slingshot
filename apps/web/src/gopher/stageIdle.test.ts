/** Settled launch figures animate only during interaction or a blink. */
import { describe, expect, it } from "vitest";
import { aimIdleDelay, aimIdleSeconds } from "./stageIdle";

describe("aim scene idle rendering", () => {
  it("rests in between blinks and wakes when there is motion", () => {
    expect(aimIdleSeconds(4)).toBe(0);
    expect(aimIdleDelay(4, false, false)).toBeCloseTo(840);
    expect(aimIdleDelay(4, true, false)).toBe(0);
    expect(aimIdleDelay(4.84, false, false)).toBe(0);
    expect(aimIdleDelay(4, false, true)).toBeUndefined();
  });
});
