/** A panorama's north column maps to the world's -Z axis for any rotation and heading. */
import { Euler, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { northUFromCenterHeading, photoNorthU, rotationForNorthU } from "./panoramaNorth";

/** Direction (world, -Z north / +X east) at image column u, as three's equirect sampler maps it. */
function columnDirection(u: number, rotationY: number): Vector3 {
  const phi = (u - 0.5) * Math.PI * 2; // three: u = atan2(z, x)/2π + 0.5
  return new Vector3(Math.cos(phi), 0, Math.sin(phi)).applyEuler(new Euler(0, rotationY, 0));
}
const heading = (v: Vector3) => ((Math.atan2(v.x, -v.z) * 180) / Math.PI + 360) % 360;

describe("panorama north alignment", () => {
  it.each([0, 0.1, 0.25, 0.61, 0.85])("puts column %s on north after rotation", (northU) => {
    expect(heading(columnDirection(northU, rotationForNorthU(northU)))).toBeCloseTo(0, 6);
  });
  it.each([0, 45, 90, 180, 270, 359])("a %s° centre heading lands the centre column on it", (h) => {
    const rotation = rotationForNorthU(northUFromCenterHeading(h));
    expect(heading(columnDirection(0.5, rotation))).toBeCloseTo(h % 360, 6);
  });
  it("keeps east to the right of north", () => {
    const rotation = rotationForNorthU(0.3);
    expect(heading(columnDirection(0.3 + 0.25, rotation))).toBeCloseTo(90, 6);
  });
  it("refuses to guess when orientation is unknown", () => {
    expect(photoNorthU({})).toBeUndefined();
    expect(photoNorthU({ centerHeading: Number.NaN })).toBeUndefined();
    expect(photoNorthU({ northU: 0.4, centerHeading: 90 })).toBe(0.4);
  });
});
