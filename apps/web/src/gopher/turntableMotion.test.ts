/** Check that gestures and buttons share the same stable 20-stop ring. */
import { describe, expect, it } from "vitest";
import {
  approachStop,
  closestStop,
  compactSeatOffset,
  compactSpotlightScale,
  dragStops,
  fullSpinGoal,
  randomStop,
  spinPosition,
  wrapStop,
} from "./turntableMotion";

describe("wardrobe turntable", () => {
  it("wraps the roster in both directions", () => {
    expect(wrapStop(-1, 20)).toBe(19);
    expect(wrapStop(20, 20)).toBe(0);
    expect(wrapStop(-41, 20)).toBe(19);
  });
  it("takes the shortest way across the end of the roster", () => {
    expect(closestStop(19, 0, 20)).toBe(20);
    expect(closestStop(0, 19, 20)).toBe(-1);
    expect(closestStop(101, 0, 20)).toBe(100);
  });
  it("drags at the same rate on phones and desktops and eases without overshoot", () => {
    const desktop = dragStops(2, -150, 600);
    const phone = dragStops(2, -75, 300);
    expect(desktop).toBeCloseTo(phone);
    const intermediate = approachStop(0, 2, 1 / 60);
    expect(intermediate).toBeGreaterThan(0);
    expect(intermediate).toBeLessThan(2);
    expect(approachStop(1.9999, 2, 0.01)).toBe(2);
  });
});

describe("random wardrobe spin", () => {
  it("chooses every other stop exactly once across equal sample intervals", () => {
    const picks = Array.from({ length: 19 }, (_, i) => randomStop(6, 20, (i + 0.5) / 19));
    expect(new Set(picks).size).toBe(19);
    expect(picks).not.toContain(6);
  });

  it("spins at least a full turn and lands on the requested costume", () => {
    const goal = fullSpinGoal(24.6, 2, 20);
    expect(goal - 24.6).toBeGreaterThanOrEqual(20);
    expect(wrapStop(goal, 20)).toBe(2);
    expect(spinPosition(24.6, goal, 0)).toBe(24.6);
    expect(spinPosition(24.6, goal, 0.5)).toBeLessThan(goal);
    expect(spinPosition(24.6, goal, 1)).toBe(goal);
  });
});

describe("compact wardrobe window", () => {
  it("shows five neighboring costumes, across both ends of the roster", () => {
    const visible = (position: number) =>
      Array.from({ length: 20 }, (_, i) => compactSeatOffset(position, i, 20)).flatMap(
        (offset, i) => (offset === undefined ? [] : [i]),
      );
    expect(visible(0)).toEqual([0, 1, 2, 18, 19]);
    expect(visible(19)).toEqual([0, 1, 17, 18, 19]);
    expect(visible(20.5)).toEqual([0, 1, 2, 3, 19]);
    expect(visible(-20)).toEqual(visible(0));
    expect(new Set(Array.from({ length: 20 }, (_, i) => visible(i)).flat()).size).toBe(20);
  });
  it("enlarges just the centered gopher, easing back to normal between seats", () => {
    expect(compactSpotlightScale(0, 0, 20)).toBeCloseTo(1.27);
    expect(compactSpotlightScale(0, 1, 20)).toBe(1);
    expect(compactSpotlightScale(0, 19, 20)).toBe(1);
    expect(compactSpotlightScale(19.75, 0, 20)).toBeCloseTo(1.135);
    expect(compactSpotlightScale(19.5, 0, 20)).toBe(1);
  });
  it("keeps seats moving smoothly across the roster seam", () => {
    expect(compactSeatOffset(19.9, 0, 20)).toBeCloseTo(0.1);
    expect(compactSeatOffset(20.1, 0, 20)).toBeCloseTo(-0.1);
    expect(compactSeatOffset(20.1, 19, 20)).toBeCloseTo(-1.1);
  });
});
