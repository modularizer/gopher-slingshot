/** The relief underneath a shot follows the same geographic samples as scoring. */
import { Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { earthReveal } from "./cinematicEarth";
import { cinematicContactSeconds } from "./cinematicFlight";
import { earthOrientation, flightSurface } from "./flightEarthFrame";

describe("Earth beneath the flight film", () => {
  it("reveals the sphere on ordinary climbs, but not at launch or contact", () => {
    expect(earthReveal(0)).toBe(0);
    expect(earthReveal(1.5)).toBeGreaterThan(0.55);
    expect(earthReveal(3)).toBe(1);
  });

  it("takes the short way across the antimeridian and north bearing", () => {
    const track = {
      durationSeconds: 20,
      points: [
        {
          seconds: 0,
          eastMeters: 0,
          forwardMeters: 0,
          heightMeters: 330,
          surface: { latitudeDeg: 40, longitudeDeg: 179, azimuthDeg: 350 },
        },
        {
          seconds: 20,
          eastMeters: 0,
          forwardMeters: 10,
          heightMeters: 5,
          surface: { latitudeDeg: 42, longitudeDeg: -179, azimuthDeg: 10 },
        },
      ],
    };
    expect(flightSurface(track, cinematicContactSeconds / 2)).toEqual({
      latitudeDeg: 41,
      longitudeDeg: 180,
      azimuthDeg: 360,
    });
  });

  it("puts zero longitude below the gopher and true north ahead", () => {
    const rotation = new Quaternion();
    earthOrientation()({ latitudeDeg: 0, longitudeDeg: 0, azimuthDeg: 0 }, rotation);
    const up = new Vector3(1, 0, 0).applyQuaternion(rotation);
    const forward = new Vector3(0, 1, 0).applyQuaternion(rotation);
    expect(up.distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-8);
    expect(forward.distanceTo(new Vector3(0, 0, -1))).toBeLessThan(1e-8);
  });
});
