/** The entrant makes contact before the outgoing gopher moves, then takes the center spot. */
import { describe, expect, it } from "vitest";
import { standardCostumes as costumes } from "../gopher/costumes";
import { nextHomeCostume, paradeBeat } from "./HomeGopherParade";
import { homeCostumeIndex, swipeCostume } from "./homeCostumeNavigation";

describe("home gopher parade", () => {
  it("has a visible approach, shoulder-check and clean handoff", () => {
    expect(paradeBeat(0, 0)).toMatchObject({ entrantX: 1.65, exitX: -0, width: 0 });
    const check = paradeBeat(0, 530);
    expect(check.entrantX).toBeCloseTo(0.48, 2);
    expect(check.exitX).toBeCloseTo(0, 3);
    expect(check.width).toBeGreaterThan(0.9);
    expect(paradeBeat(0, 900).exitX).toBeLessThan(-1.3);
    const settled = paradeBeat(0, 1_210);
    expect(settled.entrantX).toBeCloseTo(0);
    expect(settled.entrantYaw).toBeCloseTo(0);
    expect(settled.width).toBeCloseTo(0);
  });

  it("alternates approach sides and varies how much the actors hop and turn", () => {
    const a = paradeBeat(0, 850);
    const b = paradeBeat(1, 850);
    const c = paradeBeat(2, 850);
    expect(a.entrantX).toBeCloseTo(-b.entrantX);
    expect(a.entrantY).toBeLessThan(b.entrantY);
    expect(a.entrantYaw).not.toBeCloseTo(c.entrantYaw);
  });
});

describe("home wardrobe navigation", () => {
  it("visits every costume once and stops instead of running all night", () => {
    const shown = new Set([0]);
    let current = 0;
    for (let index = 1; index < costumes.length; index++) {
      current = nextHomeCostume(current, shown) ?? 0;
      expect(current).toBe(index);
      shown.add(current);
    }
    expect(nextHomeCostume(current, shown)).toBeUndefined();
  });

  it("wraps both ways and recognizes horizontal swipes without taking over scroll", () => {
    expect(homeCostumeIndex(0, -1)).toBe(costumes.length - 1);
    expect(homeCostumeIndex(costumes.length - 1, 1)).toBe(0);
    expect(swipeCostume(-64, 8)).toBe(1);
    expect(swipeCostume(64, 8)).toBe(-1);
    expect(swipeCostume(40, 60)).toBeUndefined();
    expect(swipeCostume(8, 0)).toBeUndefined();
  });
});
