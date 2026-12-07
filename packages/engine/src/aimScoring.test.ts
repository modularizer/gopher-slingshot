/** Verify that range and compass errors are independent and comparable across shot lengths. */
import { describe, expect, it } from "vitest";
import {
  aimScoringRule,
  bearingDegrees,
  measureAim,
  measureRouteAim,
  routeAimScoringRule,
  scoreAim,
} from "./aimScoring";
import { simulatePhysicalShot, simulateWithTolerance } from "./physics";
import { earthCircumferenceMeters, shortGroundTrackMeters } from "./groundTrack";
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

describe("route-aware flight scoring", () => {
  const start = at(0);
  const target = at(113.83824506452889);
  const direct = shortGroundTrackMeters(start, target);
  const around = earthCircumferenceMeters - direct;

  it("gives either correct heading and corresponding range full credit", () => {
    const east = measureRouteAim(start, target, direct, 90);
    const west = measureRouteAim(start, target, around, 270);
    expect(scoreAim(east)).toBe(5000);
    expect(scoreAim(west)).toBe(5000);
    expect(east.reference).toEqual({ distanceMeters: direct, heading: 90 });
    expect(west.reference).toEqual({ distanceMeters: around, heading: 270 });
    expect(scoreAim(measureRouteAim(start, target, direct, 270))).toBeLessThan(2000);
    expect(scoreAim(measureRouteAim(start, target, around, 90))).toBeLessThan(2000);
  });

  it("retains independent errors on a long-route miss", () => {
    const error = measureRouteAim(start, target, around * 0.75, 278);
    expect(error.headingDegrees).toBe(8);
    expect(error.distancePercent).toBeCloseTo(25);
    expect(error.range).toBe("short");
    expect(error.reference?.heading).toBe(270);
  });

  it("handles the antipode and an actual full lap back to the start", () => {
    const antipode = measureRouteAim(start, at(180), earthCircumferenceMeters / 2, 53);
    expect(antipode.headingDegrees).toBe(0);
    expect(scoreAim(antipode)).toBe(5000);
    expect(scoreAim(measureRouteAim(start, start, earthCircumferenceMeters, 180))).toBe(5000);
  });

  it("reproduces a real westbound flight that was scored against the eastbound route", () => {
    const launch = {
      azimuthDeg: 270,
      elevationDeg: 12,
      power: 0.65,
      maxSpeedMetersPerSecond: 10800,
      maxTunnelMeters: 28_968_192,
    };
    const old = simulatePhysicalShot(start, target, launch, { scoringRule: aimScoringRule });
    const fixed = simulatePhysicalShot(start, target, launch, { scoringRule: routeAimScoringRule });
    expect(old.status).toBe("landed");
    expect(old.missMeters).toBeLessThan(1);
    expect(old.score).toBe(135);
    expect(fixed.landing).toEqual(old.landing);
    expect(fixed.aimError?.reference?.heading).toBe(270);
    expect(fixed.score).toBe(5000);
    const tunnel = { ...launch, elevationDeg: -38, completeTunnel: true };
    expect(
      simulatePhysicalShot(start, target, tunnel, { scoringRule: routeAimScoringRule }),
    ).toEqual(simulatePhysicalShot(start, target, tunnel, { scoringRule: aimScoringRule }));
  });
});
