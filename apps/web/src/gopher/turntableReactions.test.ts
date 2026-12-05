/** Verify wardrobe action timing, selection feedback, and distinct blink cadences. */
import { describe, expect, it } from "vitest";
import {
  nextTrick,
  turntableBlink,
  turntableBlinkPeriod,
  turntableFrame,
} from "./turntableReactions";

describe("turntable reactions", () => {
  it("cycles jump, twist, and roll, returning to the same seat after a trick", () => {
    expect([0, 1, 2, 3].map(nextTrick)).toEqual(["jump", "twist", "roll", "jump"]);
    expect(turntableFrame("jump", 0.5).hop).toBeGreaterThan(0.5);
    expect(turntableFrame("twist", 0.5).yaw).toBeCloseTo(Math.PI);
    expect(turntableFrame("roll", 0.5).roll).toBeCloseTo(Math.PI);
    for (const trick of ["jump", "twist", "roll"] as const) {
      expect(turntableFrame(trick, 1).hop).toBeCloseTo(0);
    }
  });

  it("uses opposite physical reactions on entering and leaving the spot", () => {
    expect(turntableFrame("celebrate", 0.5).clip).toBe("Cheer");
    expect(turntableFrame("sulk", 0.5).hop).toBeLessThan(0);
    expect(turntableFrame("sulk", 0.5).slump).toBe(1);
  });

  it("gives each of the 20 characters its own recurring blink", () => {
    const ids = Array.from({ length: 20 }, (_, i) => i);
    expect(new Set(ids.map(turntableBlinkPeriod)).size).toBe(20);
    expect(turntableBlink(0, 0.44)).toBeCloseTo(0.1 / 0.22);
    expect(turntableBlink(0, 0.44 + turntableBlinkPeriod(0))).toBeCloseTo(0.1 / 0.22);
    expect(turntableBlink(1, 0.44)).toBeUndefined();
  });
});
