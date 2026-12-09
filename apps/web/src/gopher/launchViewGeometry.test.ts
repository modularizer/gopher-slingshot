/** Pose examples and invariants for the two 3D launch cameras. */
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import {
  launchViewBasis,
  launchViewElevation,
  launchViewLabel,
  launchViewRoll,
} from "./launchViewGeometry";

describe("launch camera tilt", () => {
  it("maps flat, portrait upright, landscape upright and halfway continuously", () => {
    expect(launchViewElevation(0, 0)).toBeCloseTo(Math.PI / 2);
    expect(launchViewElevation(90, 0)).toBeCloseTo(0);
    expect(launchViewElevation(0, -90)).toBeCloseTo(0);
    expect(launchViewElevation(0, 90)).toBeCloseTo(0);
    expect(launchViewElevation(45, 0)).toBeCloseTo(Math.PI / 4);
    expect(launchViewElevation(0, 45)).toBeCloseTo(Math.PI / 4);
    expect(launchViewElevation(-45, 0)).toBeCloseTo(Math.PI / 4);
    expect(launchViewElevation(30, 30)).toBeCloseTo(Math.asin(0.75));
  });

  it("keeps the fork gravity-upright in portrait, landscape and rotation lock", () => {
    expect(launchViewRoll(90, 0, 0)).toBeCloseTo(0);
    expect(launchViewRoll(0, -90, 90)).toBeCloseTo(0);
    expect(launchViewRoll(0, -90, 0)).toBeCloseTo(Math.PI / 2);
    expect(launchViewRoll(0, 0, 0)).toBeCloseTo(0);
  });

  it("does not rotate the launcher by half a turn when the phone tilts past flat", () => {
    for (const beta of [45, 15, 0, -15, -45, -85]) {
      expect(launchViewRoll(beta, 0, 0)).toBeCloseTo(0);
      expect(launchViewRoll(beta, 0, 180)).toBeCloseTo(0);
    }
    // A sideways lean is still visible, with the same left/right sense below flat.
    expect(launchViewRoll(-45, 20, 0)).toBeCloseTo(launchViewRoll(45, 20, 0));
  });

  it("handles absent or invalid sensor readings", () => {
    expect(launchViewElevation(null, 0)).toBeUndefined();
    expect(launchViewElevation(0, NaN)).toBeUndefined();
    expect(launchViewElevation(45, null)).toBeCloseTo(Math.PI / 4);
  });

  it("keeps the cameras perpendicular and the image up axis well-defined at every angle", () => {
    for (let degrees = 0; degrees <= 90; degrees += 5) {
      const angle = (degrees * Math.PI) / 180;
      const a = launchViewBasis(angle);
      const b = launchViewBasis(angle, true);
      const main = new Vector3(...a.eye);
      const inset = new Vector3(...b.eye);
      expect(main.length()).toBeCloseTo(1);
      expect(inset.length()).toBeCloseTo(1);
      expect(main.dot(inset)).toBeCloseTo(0);
      expect(main.dot(new Vector3(...a.up))).toBeCloseTo(0);
      expect(inset.dot(new Vector3(...b.up))).toBeCloseTo(0);
    }
    expect(launchViewBasis(0).up[1]).toBe(1);
    expect(launchViewBasis(Math.PI / 2, true).up[1]).toBe(1);
    expect(launchViewLabel(Math.PI / 4)).toBe("45°");
  });
});
