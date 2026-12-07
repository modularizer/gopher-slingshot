/** Verify that range and compass errors are independent and comparable across shot lengths. */
import { describe, expect, it } from "vitest";
import { aimScoringRule, bearingDegrees, measureAim, scoreAim } from "./aimScoring";
import { simulateWithTolerance } from "./physics";
import type { GeoPoint } from "./geometry";

const at = (longitudeDeg: number, latitudeDeg = 0): GeoPoint => ({
  longitudeDeg,
  latitudeDeg,
  heightMeters: 0,
});

describe("aim scoring", () => {
  it("gives partial credit on both axes without changing the 5,000-point ceiling", () => {
    expect(scoreAim({ distancePercent: 0, headingDegrees: 0 })).toBe(5000);
    expect(scoreAim({ distancePercent: 10, headingDegrees: 8 })).toBe(4316);
    expect(scoreAim({ distancePercent: 35, headingDegrees: 0 })).toBe(2500);
    expect(scoreAim({ distancePercent: 0, headingDegrees: 30 })).toBe(2500);
    expect(scoreAim({ distancePercent: 35, headingDegrees: 30 })).toBe(1250);
    expect(scoreAim({ distancePercent: 100, headingDegrees: 180 })).toBeLessThan(50);
  });

  it("treats 25% short the same at city and worldwide scales", () => {
    const short = measureAim(at(0), at(1), at(0.75), 90);
    const long = measureAim(at(0), at(60), at(45), 90);
    expect(short).toMatchObject({ range: "short", headingDegrees: 0 });
    expect(long.distancePercent).toBeCloseTo(25);
    expect(scoreAim(short)).toBe(scoreAim(long));
    expect(measureAim(at(0), at(60), at(75), 90).range).toBe("long");
  });

  it("measures the shortest compass difference, including across north", () => {
    expect(measureAim(at(0), at(0, 30), at(0, 30), 358).headingDegrees).toBe(2);
    expect(measureAim(at(25, 45), at(-155, -45), at(-155, -45), 264).headingDegrees).toBe(0);
    expect(bearingDegrees(at(-122, 38), at(140, 36))).toBeGreaterThan(270);
  });

  it("leaves old results alone and chooses new scores with the same tolerance policy", () => {
    const launch = {
      azimuthDeg: 96,
      elevationDeg: -30,
      power: 0.6,
      maxSpeedMetersPerSecond: 800,
      maxTunnelMeters: 20_000_000,
      completeTunnel: true,
    };
    const old = simulateWithTolerance(at(0), at(62), launch, 0);
    const modern = simulateWithTolerance(at(0), at(62), launch, 2, { scoringRule: aimScoringRule });
    expect(old.raw.landing).toEqual(modern.raw.landing);
    expect(old.raw.aimError).toBeUndefined();
    expect(modern.raw.aimError?.headingDegrees).toBe(6);
    expect(modern.adjusted.score).toBeGreaterThanOrEqual(modern.raw.score);
    const unlaunched = simulateWithTolerance(
      at(0),
      at(62),
      { ...launch, elevationDeg: 30, power: 0 },
      0,
      { scoringRule: aimScoringRule },
    );
    expect(unlaunched.adjusted.score).toBe(0);
    expect(unlaunched.adjusted.aimError).toBeUndefined();
  });
});
