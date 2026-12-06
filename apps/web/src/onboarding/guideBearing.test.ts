/** Guard the counterintuitive city-pair example that leads the globe lesson. */
import { describe, expect, it } from "vitest";
import { mapBearingDegrees } from "../bearing";
import {
  capeTown,
  newYork,
  perth,
  perthHeading,
  sanFrancisco,
  sydney,
  sydneyHeading,
  tokyo,
  tokyoHeading,
} from "./guideBearing";

describe("the onboarding Pacific crossing", () => {
  it("aims northwest even though the target is slightly south and almost due west on a map", () => {
    expect(tokyo.latitudeDeg).toBeLessThan(sanFrancisco.latitudeDeg);
    expect(tokyoHeading).toBe(303);
    expect(Math.round(mapBearingDegrees(sanFrancisco, tokyo))).toBe(268);
  });
  it("starts northwest from New York to Perth, despite the target being in the south", () => {
    expect(perth.latitudeDeg).toBeLessThan(0);
    expect(newYork.latitudeDeg).toBeGreaterThan(0);
    expect(perthHeading).toBeCloseTo(315, -1);
  });

  it("starts southeast from Cape Town even though Sydney is slightly north", () => {
    expect(sydney.latitudeDeg).toBeGreaterThan(capeTown.latitudeDeg);
    expect(sydneyHeading).toBeCloseTo(142, -1);
  });
});
