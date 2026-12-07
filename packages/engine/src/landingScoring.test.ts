/** Landing error scales with the start distance, not the heading or route chosen. */
import { describe, expect, it } from "vitest";
import { landingMissPercent, landingScoringRule, scoreLanding } from "./landingScoring";
import { simulatePhysicalShot } from "./physics";
import { surfaceDistanceMeters } from "./geodesy";

const place = (longitudeDeg: number) => ({ longitudeDeg, latitudeDeg: 0, heightMeters: 0 });
const start = place(0);

describe("landing miss scoring", () => {
  it("gives equal credit for an equal percentage miss regardless of the start distance", () => {
    const local = place(0.01);
    const world = place(120);
    for (const target of [local, world]) {
      const distance = surfaceDistanceMeters(start, target);
      expect(scoreLanding(landingMissPercent(start, target, distance * 0.35))).toBe(2500);
    }
    const miss = 100_000;
    expect(scoreLanding(landingMissPercent(start, world, miss))).toBeGreaterThan(
      scoreLanding(landingMissPercent(start, place(10), miss)),
    );
    expect(scoreLanding(landingMissPercent(start, start, 0))).toBe(5000);
  });

  it("awards the same points for physical flights approaching the same target from both sides", () => {
    const target = place(113.83824506452889);
    const shot = {
      azimuthDeg: 270,
      elevationDeg: 12,
      power: 0.65,
      maxSpeedMetersPerSecond: 10_800,
      maxTunnelMeters: 28_968_192,
    };
    const env = { scoringRule: landingScoringRule };
    const west = simulatePhysicalShot(start, target, shot, env);
    expect(west.score).toBe(5000);
    expect(west.missMeters).toBeLessThan(1);
    let lower = 0.25;
    let upper = 0.62;
    let east = west;
    for (let step = 0; step < 30; step++) {
      const power = (lower + upper) / 2;
      east = simulatePhysicalShot(start, target, { ...shot, azimuthDeg: 90, power }, env);
      if ((east.landing?.longitudeDeg ?? 180) > target.longitudeDeg) upper = power;
      else lower = power;
    }
    expect(east.missMeters).toBeLessThan(1);
    expect(east.score).toBe(west.score);
    const noShot = simulatePhysicalShot(start, target, { ...shot, power: 0 }, env);
    expect(noShot.score).toBe(0);
    expect(noShot.landingMissPercent).toBeUndefined();
  });
});
