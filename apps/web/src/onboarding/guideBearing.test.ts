/** Guard the counterintuitive city-pair example that leads the globe lesson. */
import { describe, expect, it } from "vitest";
import { mapBearingDegrees } from "../bearing";
import { sanFrancisco, tokyo, tokyoHeading } from "./guideBearing";

describe("the onboarding Pacific crossing", () => {
  it("aims northwest even though the target is slightly south and almost due west on a map", () => {
    expect(tokyo.latitudeDeg).toBeLessThan(sanFrancisco.latitudeDeg);
    expect(tokyoHeading).toBe(303);
    expect(Math.round(mapBearingDegrees(sanFrancisco, tokyo))).toBe(268);
  });
});
