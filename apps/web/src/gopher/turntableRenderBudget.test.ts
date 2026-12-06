/** Check actual pixel cost, not just the chosen ratio. */
import { describe, expect, it } from "vitest";
import { wardrobePixelRatio } from "./turntableRenderBudget";

describe("handheld wardrobe drawing buffer", () => {
  it("uses native retina pixels on small stages without stretching low-DPI displays", () => {
    expect(wardrobePixelRatio(2, 292, 230)).toBe(2);
    expect(wardrobePixelRatio(1, 362, 230)).toBe(1);
    expect(wardrobePixelRatio(3, 362, 230)).toBeGreaterThan(2.5);
  });

  it("never exceeds its pixel ceiling and drops substantially when animation gets expensive", () => {
    const width = 414;
    const height = 360;
    const sharp = wardrobePixelRatio(3, width, height);
    const reduced = wardrobePixelRatio(3, width, height, true);
    expect(sharp ** 2 * width * height).toBeCloseTo(560_000);
    expect(reduced).toBe(1.6);
    expect(reduced).toBeLessThan(sharp);
  });
});
