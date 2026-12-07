/** Gameplay display choices depend on the selected mode and round, never the hidden target. */
import { describe, expect, it } from "vitest";
import { headingDisplay, roundScenery, startingLauncher } from "./roundAimPlan";

describe("gesture-first round setup", () => {
  it("cycles the round scenery deterministically", () => {
    expect([0, 1, 2, 3, 4].map(roundScenery)).toEqual([
      "street",
      "forest",
      "empire",
      "summit",
      "street",
    ]);
  });
  it("shows a cardinal heading and wraps to north", () => {
    expect(headingDisplay(225)).toEqual({ degrees: 225, cardinal: "SW" });
    expect(headingDisplay(359.8)).toEqual({ degrees: 0, cardinal: "N" });
  });
  it("starts domestic collections on a more usable tier", () => {
    expect(startingLauncher("usa")).toBe("continent");
    expect(startingLauncher("world")).toBe("planet");
  });
});
