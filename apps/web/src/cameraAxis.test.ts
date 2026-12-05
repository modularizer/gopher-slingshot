/** Where the rear camera looks, from device orientation angles. */
import { describe, expect, it } from "vitest";
import { projectCameraAxis } from "./controls";

const near = (value: number | undefined, expected: number): void => {
  expect(value).toBeCloseTo(expected, 5);
};

describe("projectCameraAxis", () => {
  it("looks level along the heading when the phone stands upright", () => {
    const north = projectCameraAxis({ alpha: 0, beta: 90, gamma: 0 });
    near(north?.heading, 0);
    near(north?.elevation, 0);
    const east = projectCameraAxis({ alpha: 270, beta: 90, gamma: 0 });
    near(east?.heading, 90);
    near(east?.elevation, 0);
  });

  it("looks straight down when the phone lies face up", () => {
    near(projectCameraAxis({ alpha: 0, beta: 0, gamma: 0 })?.elevation, -90);
  });

  it("uses the compass heading on iOS", () => {
    const south = projectCameraAxis({ alpha: 0, beta: 90, gamma: 0, webkitCompassHeading: 180 });
    near(south?.heading, 180);
  });

  it("has no reading without angles", () => {
    expect(projectCameraAxis({ alpha: null, beta: null, gamma: null })).toBeNull();
  });
});
