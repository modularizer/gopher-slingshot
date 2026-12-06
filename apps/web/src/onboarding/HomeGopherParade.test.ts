/** The entrant makes contact before the outgoing gopher moves, then takes the center spot. */
import { describe, expect, it } from "vitest";
import { paradeBeat } from "./HomeGopherParade";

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
