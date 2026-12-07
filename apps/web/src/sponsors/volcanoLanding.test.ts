/** Representative geographic and seeded-roll behavior for a rare landing. */
import { describe, expect, it } from "vitest";
import { findVolcanicRegion, selectVolcanoLanding } from "./volcanoLanding";

const endpoint = { latitude: 46.2, longitude: -122.18 };

describe("volcano landing", () => {
  it("uses positively identified areas with scoped regional distances", () => {
    expect(findVolcanicRegion(endpoint)).toMatchObject({
      volcano: "Mount St. Helens",
      distanceKm: 0,
    });
    expect(findVolcanicRegion({ latitude: 46.26, longitude: -122.15 })?.distanceKm).toBeCloseTo(
      7.06,
      0,
    );
    expect(findVolcanicRegion({ latitude: 45.52, longitude: -122.67 })).toBeUndefined();
    expect(findVolcanicRegion({ latitude: 26, longitude: -100 })).toBeUndefined();
    expect(findVolcanicRegion({ latitude: NaN, longitude: 0 })).toBeUndefined();
    expect(findVolcanicRegion({ latitude: 47, longitude: 900 })).toBeUndefined();
  });

  it("is stable and stays a conditional minority of actual landings", () => {
    const shots = Array.from({ length: 2500 }, (_, i) => ({
      endpoint,
      seed: `demo-game:4:${i.toString()}`,
      surface: "land" as const,
      travel: "flight" as const,
    }));
    const chosen = shots.map(selectVolcanoLanding);
    expect(shots.map(selectVolcanoLanding)).toEqual(chosen);
    const rate = chosen.filter(Boolean).length / shots.length;
    expect(rate).toBeGreaterThan(0.1);
    expect(rate).toBeLessThan(0.15);
    const winner = shots[chosen.findIndex(Boolean)];
    if (!winner) throw new Error("Expected a winning shot seed");
    expect(selectVolcanoLanding({ ...winner, surface: "water" })).toBeUndefined();
    expect(selectVolcanoLanding({ ...winner, surface: "unknown" })).toBeUndefined();
    expect(selectVolcanoLanding({ ...winner, travel: "dig" })).toBeUndefined();
    expect(
      selectVolcanoLanding({ ...winner, endpoint: { latitude: 0, longitude: 0 } }),
    ).toBeUndefined();
  });
});
