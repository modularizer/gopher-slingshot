/** The calibration step round-trips through the address without disturbing other parameters. */
import { describe, expect, it } from "vitest";
import { urlCalibrationStep, withCalibrationStep } from "./calibrationUrl";

describe("calibration url", () => {
  it("reads only known steps", () => {
    expect(urlCalibrationStep("?cal=map")).toBe("map");
    expect(urlCalibrationStep("?cal=sensor&c=x")).toBe("sensor");
    expect(urlCalibrationStep("?cal=bogus")).toBeUndefined();
    expect(urlCalibrationStep("")).toBeUndefined();
  });

  it("sets and clears the step, keeping other parameters", () => {
    expect(withCalibrationStep("?c=fox", "map")).toBe("?c=fox&cal=map");
    expect(withCalibrationStep("?c=fox&cal=map", undefined)).toBe("?c=fox");
    expect(withCalibrationStep("?cal=map", undefined)).toBe("");
  });
});
