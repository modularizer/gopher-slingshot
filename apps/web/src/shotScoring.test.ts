/** Exercise the actual room scorer with a launcher that reaches the far side and keeps going. */
import {
  aimScoringRule,
  bearingDegrees,
  landingScoringRule,
  longRouteScoringRule,
  routeAimScoringRule,
  surfaceDistanceMeters,
} from "@gopher/engine";
import { describe, expect, it } from "vitest";
import { scoreShot } from "./shotScoring";
import { planFlight } from "./flightRangePlanner";
import { launchers } from "./locations";
import { resolveOrigin } from "./launchOrigins";

function required<T>(value: T | null | undefined): T {
  if (value == null) throw new Error("Missing score or course fixture");
  return value;
}

describe("live shot scoring", () => {
  it("awards full credit when Planet lands via the long way around Earth", () => {
    const origin = "geo:virtual:0.00000:0.00000:0.0";
    const target = "geo:virtual:0.00000:113.83825:0.0";
    const launch = { launcherId: "planet", azimuthDeg: 270, elevationDeg: 12, power: 0.65 };
    const old = scoreShot(origin, target, launch, 0, aimScoringRule);
    const fixed = scoreShot(origin, target, launch, 0, routeAimScoringRule);
    expect(fixed?.missMeters).toBe(old?.missMeters);
    expect(old?.score).toBeLessThan(150);
    expect(fixed?.score).toBe(5000);
    expect(scoreShot(origin, target, launch, 0, landingScoringRule)).toEqual(fixed);
    const bonus = required(scoreShot(origin, target, launch, 0, longRouteScoringRule));
    expect(bonus.longRouteBonus).toBeGreaterThan(1200);
    expect(bonus.score).toBe(5000 + (bonus.longRouteBonus ?? 0));
    expect(bonus.rawScore).toBe(bonus.score);
  });
  it("earns the bonus with the actual Planet Buster range planner on a real course", () => {
    const start = "photo-times-square";
    const end = "sydney";
    const origin = required(resolveOrigin(start)).point;
    const target = required(resolveOrigin(end)).point;
    const launcher = required(launchers.find(({ id }) => id === "planet"));
    const heading = (bearingDegrees(origin, target) + 180) % 360;
    const meters = 40_030_174 - surfaceDistanceMeters(origin, target);
    const { plan } = planFlight({ origin, launcher, heading, meters });
    const fired = required(plan);
    const launch = {
      launcherId: launcher.id,
      azimuthDeg: heading,
      elevationDeg: fired.elevation,
      power: fired.power / 100,
    };
    const result = required(scoreShot(start, end, launch, 1, longRouteScoringRule));
    expect(result.status).toBe("landed");
    expect(result.missMeters).toBeLessThan(200_000);
    expect(result.longRouteBonus).toBeGreaterThan(1000);
    expect(result.score).toBeGreaterThan(6000);
  }, 30_000);
});
