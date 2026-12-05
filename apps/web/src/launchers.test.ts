/** Preserve the explicitly requested nine launcher ranges and upgrade order. */
import { describe, expect, it } from "vitest";
import { launchers } from "./locations";

const expected = [
  ["Grass", "400 yd", 400 * 0.9144],
  ["Toothpick", "1 mile", 1609.344],
  ["Sapling", "5 miles", 5 * 1609.344],
  ["Twig", "20 miles", 20 * 1609.344],
  ["Oak", "100 miles", 100 * 1609.344],
  ["Titanium", "500 miles", 500 * 1609.344],
  ["Rocket", "2,000 miles", 2000 * 1609.344],
  ["Orbital", "6,000 miles", 6000 * 1609.344],
  ["Planet Buster", "18,000 miles", 18000 * 1609.344],
] as const;

describe("slingshot progression", () => {
  it("offers nine ordered tiers in the requested imperial units", () => {
    expect(launchers).toHaveLength(expected.length);
    expected.forEach(([name, label, meters], index) => {
      const launcher = launchers[index];
      expect(launcher?.name).toBe(name);
      expect(launcher?.rangeLabel).toBe(label);
      expect(launcher?.range).toBeCloseTo(meters, 3);
    });
  });

  it("increases travel budget and physical launch speed monotonically", () => {
    for (let index = 1; index < launchers.length; index++) {
      const previous = launchers[index - 1];
      const current = launchers[index];
      expect(current?.range).toBeGreaterThan(previous?.range ?? Infinity);
      expect(current?.maxSpeed).toBeGreaterThan(previous?.maxSpeed ?? Infinity);
    }
  });

  it("preserves the five existing launcher identifiers for saved rounds", () => {
    expect(launchers.map((launcher) => launcher.id)).toEqual([
      "grass",
      "toothpick",
      "sapling",
      "neighborhood",
      "region",
      "country",
      "continent",
      "orbital",
      "planet",
    ]);
  });

  it("gives each tier its own offline SVG asset", () => {
    const names = launchers.map((launcher) => launcher.asset);
    expect(new Set(names).size).toBe(9);
    for (const name of names) {
      expect(name.startsWith("slingshots/")).toBe(true);
      expect(name.endsWith(".svg")).toBe(true);
    }
  });
});
