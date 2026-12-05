/** WGS84 geometry and true-north aiming regression tests. */
import { describe, expect, it } from "vitest";
import { aimAt, fromEcef, normalizeHeadingDegrees, toEcef } from "./index";

describe("normalizeHeadingDegrees", () => {
  it("wraps positive and negative headings", () => {
    expect(normalizeHeadingDegrees(360)).toBe(0);
    expect(normalizeHeadingDegrees(-90)).toBe(270);
    expect(normalizeHeadingDegrees(721)).toBe(1);
  });

  it("rejects nonfinite inputs", () => {
    expect(() => normalizeHeadingDegrees(Number.NaN)).toThrow(RangeError);
    expect(() => normalizeHeadingDegrees(Infinity)).toThrow(RangeError);
  });
});

const origin = { latitudeDeg: 40.7484, longitudeDeg: -73.9857, heightMeters: 0 };
const target = { latitudeDeg: 48.8584, longitudeDeg: 2.2945, heightMeters: 0 };

describe("WGS84 geometry", () => {
  it("round trips geodetic coordinates", () => {
    const actual = fromEcef(toEcef(origin));
    expect(actual.latitudeDeg).toBeCloseTo(origin.latitudeDeg, 6);
    expect(actual.longitudeDeg).toBeCloseTo(origin.longitudeDeg, 6);
    expect(actual.heightMeters).toBeCloseTo(0, 3);
  });

  it("computes a true-north eastward azimuth on the equator", () => {
    const east = { latitudeDeg: 0, longitudeDeg: 1, heightMeters: 0 };
    const equator = { latitudeDeg: 0, longitudeDeg: 0, heightMeters: 0 };
    const aim = aimAt(equator, east);
    expect(aim.azimuthDeg).toBeCloseTo(90, 6);
    // A surface target one degree away lies below the local tangent plane.
    expect(aim.elevationDeg).toBeCloseTo(-0.5, 3);
    expect(aim.distanceMeters).toBeGreaterThan(111_000);
  });

  it("reports a long global chord and finite angles", () => {
    const aim = aimAt(origin, target);
    expect(aim.distanceMeters).toBeGreaterThan(5_500_000);
    expect(Number.isFinite(aim.azimuthDeg)).toBe(true);
    expect(Number.isFinite(aim.elevationDeg)).toBe(true);
  });

  it("rejects invalid geodetic points", () => {
    expect(() => toEcef({ latitudeDeg: 91, longitudeDeg: 0, heightMeters: 0 })).toThrow(RangeError);
    expect(() => toEcef({ latitudeDeg: 0, longitudeDeg: Number.NaN, heightMeters: 0 })).toThrow(
      RangeError,
    );
  });
});
