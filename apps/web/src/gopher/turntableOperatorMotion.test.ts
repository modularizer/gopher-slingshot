/** The wheel's release cue happens at a fully pulled lever, never during the return. */
import { describe, expect, it } from "vitest";
import { leverDetentMs, leverPullAmount, leverReturnMs } from "./turntableOperatorMotion";

describe("the wardrobe lever", () => {
  it("eases into the spin detent and holds there", () => {
    expect(leverPullAmount(-10)).toBe(0);
    expect(leverPullAmount(0)).toBe(0);
    expect(leverPullAmount(leverDetentMs / 2)).toBeCloseTo(0.5, 5);
    expect(leverPullAmount(leverDetentMs)).toBe(1);
    expect(leverPullAmount(leverDetentMs + 50)).toBe(1);
  });
  it("returns completely to its resting pose", () => {
    expect(leverPullAmount(leverReturnMs - 200)).toBeGreaterThan(0);
    expect(leverPullAmount(leverReturnMs)).toBe(0);
    expect(leverPullAmount(leverReturnMs + 200)).toBe(0);
  });
});
