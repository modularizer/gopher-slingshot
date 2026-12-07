/** Exercise the actual room scorer with a launcher that reaches the far side and keeps going. */
import { aimScoringRule, landingScoringRule, routeAimScoringRule } from "@gopher/engine";
import { describe, expect, it } from "vitest";
import { scoreShot } from "./shotScoring";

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
  });
});
