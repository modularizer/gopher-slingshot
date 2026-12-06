/** The revealed route follows a stable, short great circle independent of view orientation. */
import { expect, it } from "vitest";
import { aimGlobeArc, aimGlobePoint } from "./aimGlobeGeometry";

function point(latitudeDeg: number, longitudeDeg: number) {
  return { latitudeDeg, longitudeDeg, heightMeters: 0 };
}

it("takes the shorter transpacific arc and bends north", () => {
  const arc = aimGlobeArc(point(37.7749, -122.4194), point(35.6762, 139.6503));
  expect(arc.miles).toBeGreaterThan(5000);
  expect(arc.miles).toBeLessThan(5500);
  expect(Math.max(...arc.samples.map((sample) => sample.y))).toBeGreaterThan(0.75);
  for (const sample of arc.samples) expect(sample.length()).toBeCloseTo(1);
});

it("handles identical and antipodal points", () => {
  expect(aimGlobeArc(point(0, 0), point(0, 0)).samples).toEqual([]);
  const arc = aimGlobeArc(point(0, 0), point(0, 180));
  expect(arc.miles).toBeCloseTo(Math.PI * 3958.76);
  expect(arc.samples.length).toBeGreaterThan(2);
  expect(arc.samples.every((sample) => Number.isFinite(sample.x + sample.y + sample.z))).toBe(true);
});

it("aligns longitude and poles with the Earth texture", () => {
  expect(aimGlobePoint(point(0, 0)).x).toBeCloseTo(1);
  expect(aimGlobePoint(point(0, 90)).z).toBeCloseTo(-1);
  expect(aimGlobePoint(point(90, 42)).y).toBeCloseTo(1);
});
