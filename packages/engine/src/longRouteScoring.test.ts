/** A long-route bonus requires a distinct, close, first-pass airborne route. */
import { describe, expect, it } from "vitest";
import { earthCircumferenceMeters, shortGroundTrackMeters } from "./groundTrack";
import { landingScoringRule } from "./landingScoring";
import { longRouteScoringRule, maximumLongRouteBonus, scoreLongRoute } from "./longRouteScoring";
import { simulatePhysicalShot, simulateWithTolerance } from "./physics";

const place = (longitudeDeg: number) => ({ longitudeDeg, latitudeDeg: 0, heightMeters: 0 });
const origin = place(0);
const target = place(113.83824506452889);
const circumference = earthCircumferenceMeters;
const short = shortGroundTrackMeters(origin, target);
const long = circumference - short;
const shot = {
  azimuthDeg: 270,
  elevationDeg: 12,
  power: 0.65,
  maxSpeedMetersPerSecond: 10_800,
  maxTunnelMeters: 28_968_192,
};
const env = { scoringRule: longRouteScoringRule };

describe("long-way bonus", () => {
  it("pays up to 1,250 and scales with landing accuracy and how distinct the routes are", () => {
    expect(scoreLongRoute(origin, target, long, 0)).toBe(maximumLongRouteBonus);
    expect(scoreLongRoute(origin, target, long, 500_000)).toBe(625);
    expect(scoreLongRoute(origin, target, long, 1_000_000)).toBe(0);
    const lessDistinct = place(162);
    const lessDistinctLong = circumference - shortGroundTrackMeters(origin, lessDistinct);
    expect(scoreLongRoute(origin, lessDistinct, lessDistinctLong, 0)).toBe(625);
  });

  it("rejects the short route, ambiguous half-globe shots, an extra lap and the start itself", () => {
    expect(scoreLongRoute(origin, target, short, 0)).toBe(0);
    expect(scoreLongRoute(origin, target, long + circumference, 0)).toBe(0);
    expect(scoreLongRoute(origin, target, circumference / 2, 0)).toBe(0);
    expect(scoreLongRoute(origin, place(180), circumference / 2, 0)).toBe(0);
    const almostOpposite = place(176);
    expect(
      scoreLongRoute(
        origin,
        almostOpposite,
        circumference - shortGroundTrackMeters(origin, almostOpposite),
        0,
      ),
    ).toBe(0);
    expect(scoreLongRoute(origin, origin, circumference, 0)).toBe(0);
  });

  it("rewards a real westbound long route, but leaves v4, eastbound, dig and no-shot scores intact", () => {
    const old = simulatePhysicalShot(origin, target, shot, { scoringRule: landingScoringRule });
    const west = simulatePhysicalShot(origin, target, shot, env);
    expect(west.landing).toEqual(old.landing);
    expect(old.score).toBe(5000);
    expect(west.score).toBe(6250);
    expect(west.longRouteBonus).toBe(1250);
    const east = simulatePhysicalShot(
      origin,
      target,
      { ...shot, azimuthDeg: 90, power: 0.45 },
      env,
    );
    expect(east.longRouteBonus).toBeUndefined();
    const dig = simulatePhysicalShot(
      origin,
      target,
      { ...shot, elevationDeg: -32, completeTunnel: true },
      env,
    );
    expect(dig.status).toBe("landed");
    expect(dig.longRouteBonus).toBeUndefined();
    expect(simulatePhysicalShot(origin, target, { ...shot, power: 0 }, env).score).toBe(0);
  });

  it("applies aim tolerance to the base points, not to bonus qualification or size", () => {
    const off = { ...shot, azimuthDeg: 272 };
    const plain = simulateWithTolerance(origin, target, off, 3, {
      scoringRule: landingScoringRule,
    });
    const bonus = simulateWithTolerance(origin, target, off, 3, env);
    expect(bonus.raw.longRouteBonus).toBeGreaterThan(0);
    expect(bonus.raw.longRouteBonus).toBeLessThan(1250);
    expect(bonus.adjusted.longRouteBonus).toBe(bonus.raw.longRouteBonus);
    expect(bonus.adjusted.score).toBe(plain.adjusted.score + (bonus.raw.longRouteBonus ?? 0));
    expect(bonus.adjustedLaunch).toEqual(plain.adjustedLaunch);
  });
});
