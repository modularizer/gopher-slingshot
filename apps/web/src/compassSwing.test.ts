/** Compass swing fits recover a heading-dependent error curve from landmark sightings. */
import { describe, expect, it } from "vitest";
import { headingQuality } from "./aimCalibrationFit";
import {
  correctHeading,
  emptiestDirection,
  fitSwing,
  harmonicTerm,
  largestGap,
  type Harmonics,
} from "./compassSwing";

/** A sighting whose phone reading `measured` is off by the given curve. */
function sighting(measured: number, offset: number, harmonics: Harmonics) {
  return {
    measured,
    trueBearing: (measured + offset + harmonicTerm(harmonics, measured) + 360) % 360,
  };
}

const curve: Harmonics = [5, -4, 2, 1];

describe("fitSwing", () => {
  it("has nothing to fit without sightings", () => {
    expect(fitSwing([])).toBeUndefined();
  });

  it("recovers a full curve from six landmarks spread round the compass", () => {
    const samples = [10, 70, 130, 190, 250, 310].map((m) => sighting(m, 3, curve));
    const fit = fitSwing(samples);
    expect(fit?.order).toBe(2);
    expect(fit?.offset).toBeCloseTo(3, 1);
    fit?.harmonics.forEach((value, index) => {
      expect(value).toBeCloseTo(curve[index] ?? 0, 1);
    });
    expect(fit?.spread).toBeLessThan(0.1);
    expect(fit && headingQuality(fit)).toBe("good");
  });

  it("uses only the once-round terms with four landmarks", () => {
    const once: Harmonics = [6, -3, 0, 0];
    const fit = fitSwing([0, 90, 180, 270].map((m) => sighting(m, 2, once)));
    expect(fit?.order).toBe(1);
    expect(fit?.offset).toBeCloseTo(2, 1);
    expect(fit?.harmonics[0]).toBeCloseTo(6, 0);
    expect(fit?.harmonics[1]).toBeCloseTo(-3, 0);
  });

  it("falls back to a constant when landmarks are bunched on one side", () => {
    const fit = fitSwing([20, 40, 60, 80, 100, 120].map((m) => sighting(m, 8, curve)));
    expect(fit?.order).toBe(0);
    expect(fit?.largestGap).toBeGreaterThan(200);
  });

  it("finds a plain offset with a flat curve", () => {
    const fit = fitSwing([10, 70, 130, 190, 250, 310].map((m) => sighting(m, 7, [0, 0, 0, 0])));
    expect(fit?.offset).toBeCloseTo(7, 1);
    expect(Math.max(...(fit?.harmonics ?? []).map(Math.abs))).toBeLessThan(0.1);
  });

  it("sets aside a mis-tapped landmark", () => {
    const good = [10, 70, 130, 190, 250, 310].map((m) => sighting(m, 3, [0, 0, 0, 0]));
    const bad = { measured: 100, trueBearing: 220 };
    const fit = fitSwing([...good.slice(0, 3), bad, ...good.slice(3)]);
    expect(fit?.rejected).toEqual([3]);
    expect(fit?.offset).toBeCloseTo(3, 1);
  });

  it("works across north", () => {
    const fit = fitSwing([350, 5, 20].map((m) => sighting(m, -10, [0, 0, 0, 0])));
    expect(fit?.offset).toBeCloseTo(-10, 1);
  });
});

describe("applying a swing", () => {
  it("undoes the distortion it was fitted to", () => {
    const samples = [10, 70, 130, 190, 250, 310].map((m) => sighting(m, 3, curve));
    const fit = fitSwing(samples);
    for (const { measured, trueBearing } of [sighting(45, 3, curve), sighting(220, 3, curve)]) {
      const corrected = correctHeading(fit?.offset ?? 0, fit?.harmonics ?? [0, 0, 0, 0], measured);
      expect(corrected).toBeCloseTo(trueBearing, 0);
    }
  });
});

describe("coverage", () => {
  it("measures the largest empty arc", () => {
    expect(largestGap([0, 90, 180, 270])).toBe(90);
    expect(largestGap([350, 10])).toBe(340);
    expect(largestGap([])).toBe(360);
  });

  it("points at the middle of the emptiest arc", () => {
    expect(emptiestDirection([0, 90, 180])).toBe(270);
    expect(emptiestDirection([])).toBeUndefined();
  });
});
