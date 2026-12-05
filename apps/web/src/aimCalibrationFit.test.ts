/** Heading and pitch correction fits from known-reference sightings. */
import { describe, expect, it } from "vitest";
import {
  angleDifference,
  averageHeading,
  fitHeading,
  fitPitch,
  headingQuality,
  windowSpread,
} from "./aimCalibrationFit";

describe("angleDifference", () => {
  it("takes the short way round north", () => {
    expect(angleDifference(5, 355)).toBe(10);
    expect(angleDifference(355, 5)).toBe(-10);
  });
});

describe("fitHeading", () => {
  it("has nothing to fit without sightings", () => {
    expect(fitHeading([])).toBeUndefined();
  });

  it("corrects a constant sensor offset from one landmark", () => {
    const fit = fitHeading([{ trueBearing: 90, measured: 70 }]);
    expect(fit?.offset).toBe(20);
    expect(fit?.spread).toBe(0);
  });

  it("averages agreeing landmarks across north", () => {
    const fit = fitHeading([
      { trueBearing: 10, measured: 350 },
      { trueBearing: 100, measured: 82 },
    ]);
    expect(fit?.offset).toBe(19);
    expect(fit?.spread).toBeCloseTo(1, 5);
    expect(fit && headingQuality(fit)).toBe("good");
  });

  it("sets aside one mis-tapped landmark when there are three", () => {
    const fit = fitHeading([
      { trueBearing: 90, measured: 80 },
      { trueBearing: 180, measured: 171 },
      { trueBearing: 300, measured: 200 },
    ]);
    expect(fit?.rejected).toEqual([2]);
    expect(fit?.offset).toBeCloseTo(9.5, 5);
  });

  it("keeps two disagreeing landmarks but calls them poor", () => {
    const fit = fitHeading([
      { trueBearing: 90, measured: 80 },
      { trueBearing: 180, measured: 140 },
    ]);
    expect(fit?.rejected).toEqual([]);
    expect(headingQuality(fit)).toBe("poor");
  });

  it("rates a single sighting fair, never good", () => {
    expect(headingQuality(fitHeading([{ trueBearing: 0, measured: 3 }]))).toBe("fair");
    expect(headingQuality(undefined)).toBe("poor");
  });
});

describe("fitPitch", () => {
  it("has nothing to fit without captures", () => {
    expect(fitPitch([])).toBeUndefined();
  });

  it("corrects a level offset", () => {
    expect(fitPitch([{ axis: "top", expected: 0, measured: -3 }])).toEqual({
      offset: 3,
      disagreement: 0,
    });
  });

  it("corrects the camera axis in the opposite sense to the top edge", () => {
    const fit = fitPitch([
      { axis: "top", expected: 0, measured: 3 },
      { axis: "camera", expected: 0, measured: -3 },
    ]);
    expect(fit).toEqual({ offset: -3, disagreement: 0 });
  });

  it("averages level and vertical and reports their disagreement", () => {
    const fit = fitPitch([
      { axis: "top", expected: 0, measured: 2 },
      { axis: "top", expected: 90, measured: 86 },
    ]);
    expect(fit?.offset).toBe(1);
    expect(fit?.disagreement).toBe(6);
  });
});

describe("reading windows", () => {
  it("averages readings that straddle north", () => {
    expect(averageHeading([358, 2])).toBeCloseTo(0, 5);
    expect(windowSpread([358, 2])).toBeCloseTo(2, 5);
  });
});
