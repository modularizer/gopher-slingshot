/** Bearings, heading labels and fired/true facts shown on the personal result card. */
import { describe, expect, it } from "vitest";
import { bearingDegrees, mapBearingDegrees } from "./bearing";
import { correctFact, digFacts, firedFact, headingLabel, resultFacts } from "./shotFacts";

const at = (latitudeDeg: number, longitudeDeg: number) => ({
  latitudeDeg,
  longitudeDeg,
  heightMeters: 0,
});

describe("shot facts", () => {
  it("computes initial bearings", () => {
    expect(bearingDegrees(at(0, 0), at(10, 0))).toBeCloseTo(0, 5);
    expect(bearingDegrees(at(0, 0), at(0, 10))).toBeCloseTo(90, 5);
    expect(bearingDegrees(at(0, 0), at(-10, 0))).toBeCloseTo(180, 5);
    expect(bearingDegrees(at(0, 0), at(0, -10))).toBeCloseTo(270, 5);
  });
  it("separates the flat-map direction from the launch bearing on long shots", () => {
    expect(mapBearingDegrees(at(60, 0), at(60, 10))).toBeCloseTo(90, 5);
    expect(mapBearingDegrees(at(0, 0), at(10, 0))).toBeCloseTo(0, 5);
    // Times Square aimed a hair south of east: the real landing sits well south-east on a map.
    const landing = at(-11.2, 21.8);
    expect(bearingDegrees(at(40.758, -73.9855), landing)).toBeCloseTo(94.9, 0);
    expect(mapBearingDegrees(at(40.758, -73.9855), landing)).toBeGreaterThan(120);
  });
  it("labels headings with a compass point", () => {
    expect(headingLabel(0)).toBe("0° N");
    expect(headingLabel(92)).toBe("92° E");
    expect(headingLabel(-45)).toBe("315° NW");
  });
  it("reports where the shot really lands, not the nominal pull", () => {
    const here = at(40, -100);
    const launch = { launcherId: "toothpick", azimuthDeg: 90, elevationDeg: 38, power: 0.5 };
    const fact = firedFact(launch, here);
    expect(fact.miles).toMatch(/mi$/);
    expect(Number.parseFloat(fact.miles ?? "")).toBeGreaterThan(0.1);
    expect(fact.heading).toBe("90.0° E");
    expect(firedFact({ ...launch, elevationDeg: -30 }, here).down).toBe("30.0° down");
  });
  it("compares the fired and WGS84 ideal chords, not surface miles or target altitude", () => {
    const launch = { launcherId: "toothpick", azimuthDeg: 90, elevationDeg: -45, power: 1 };
    const origin = at(0, 0);
    const target = { ...at(0, 60), heightMeters: 2000 };
    const facts = digFacts(launch, origin, target);
    expect(facts).toEqual(resultFacts(launch, origin, target));
    expect(facts.fired).toEqual({ heading: "90.0° E", down: "45.0° down", miles: "5,605 mi" });
    expect(facts.correct).toEqual({ heading: "90.0° E", down: "30.0° down", miles: "3,963 mi" });
    expect(digFacts(launch, origin, at(0, 180)).correct).toEqual({
      heading: "Any heading",
      down: "90.0° down",
      miles: "7,926 mi",
    });
  });
  it("reports the true distance and heading", () => {
    const fact = correctFact(at(0, 0), at(0, 1));
    expect(fact.heading).toBe("90.0° E");
    expect(fact.miles).toBe("69.2 mi");
  });
});
