/** The display keeps its CSS framing even when spending fewer framebuffer pixels. */
import { describe, expect, it } from "vitest";
import { createRenderPressure, insetQuality, mainPixelRatio } from "./renderBudget";

describe("render budget", () => {
  it("caps a high-DPI phone and high-resolution desktop independently of CSS size", () => {
    expect(mainPixelRatio(3, 390, 844, true)).toBe(1.25);
    expect(mainPixelRatio(2, 3840, 2160, false) ** 2 * 3840 * 2160).toBeCloseTo(2_250_000);
    expect(mainPixelRatio(1, 390, 844, true, true)).toBeCloseTo(0.76);
  });

  it("renders the inset at lower resolution without mobile multisampling", () => {
    expect(insetQuality(true, false)).toEqual({ samples: 0, ratio: 0.82 });
    expect(insetQuality(false, true)).toEqual({ samples: 0, ratio: 0.62 });
  });

  it("waits for sustained load and recovers slowly", () => {
    const budget = createRenderPressure();
    for (let i = 0; i < 11; i++) expect(budget.sample(13, 16, 16)).toBe(false);
    expect(budget.sample(13, 16, 16)).toBe(true);
    expect(budget.reduced).toBe(true);
    for (let i = 0; i < 139; i++) expect(budget.sample(5, 16, 16)).toBe(false);
    expect(budget.sample(5, 16, 16)).toBe(true);
    expect(budget.reduced).toBe(false);
  });
});
