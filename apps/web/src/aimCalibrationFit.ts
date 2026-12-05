/**
 * Turns phone readings taken against known real-world references into a heading and pitch
 * correction. Heading references are landmarks whose true bearing comes from the map; pitch
 * references are the phone held level (0°) and straight up (90°). All angles are degrees; headings
 * are clockwise from true north, elevation is the top edge above the horizon.
 */
import { wrapHeading } from "./controls";

/** One landmark sighting: the raw phone heading while pointing at a mapped object. */
export interface HeadingSample {
  /** True bearing from the standing point to the landmark, from the map. */
  trueBearing: number;
  /** The phone's uncorrected heading while its top edge pointed at the landmark. */
  measured: number;
}

/**
 * A phone pitch capture: what the raw sensor said when the aimed axis was truly at `expected`.
 * A tilt bias raises the top edge's elevation but lowers the camera's, so the two axes correct in
 * opposite senses.
 */
export interface PitchSample {
  /** Which phone axis was aimed: the top edge, or the rear camera. */
  axis: "top" | "camera";
  /** The true elevation of that axis, degrees. */
  expected: number;
  measured: number;
}

export interface HeadingFit {
  /** Add to the raw heading to get true heading. */
  offset: number;
  /** Largest remaining error over the samples kept, degrees. */
  spread: number;
  /** Samples that agreed, in input order. */
  used: readonly number[];
  /** Samples set aside as outliers, in input order. */
  rejected: readonly number[];
}

export interface PitchFit {
  /** Add to the raw elevation to get true elevation. */
  offset: number;
  /** How far the level and vertical captures disagree, degrees; 0 with only one capture. */
  disagreement: number;
}

export type CalibrationQuality = "good" | "fair" | "poor";

/** The signed shortest rotation from `from` to `to`, in [-180, 180). */
export function angleDifference(to: number, from: number): number {
  return wrapHeading(to - from + 180) - 180;
}

function sampleError(sample: HeadingSample): number {
  return angleDifference(sample.trueBearing, sample.measured);
}

/** Circular mean of angles in degrees. */
function circularMean(angles: readonly number[]): number {
  let x = 0;
  let y = 0;
  for (const angle of angles) {
    x += Math.cos((angle * Math.PI) / 180);
    y += Math.sin((angle * Math.PI) / 180);
  }
  return (Math.atan2(y, x) * 180) / Math.PI;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const high = sorted[middle] ?? 0;
  return sorted.length % 2 === 1 ? high : (high + (sorted[middle - 1] ?? high)) / 2;
}

/** A sighting more than this far from the median disagrees with the others and is set aside. */
export const outlierDegrees = 20;

/**
 * Heading correction from one or more sightings. With three or more, sightings far from the
 * median correction are rejected so one mis-tapped landmark cannot skew the result.
 */
export function fitHeading(samples: readonly HeadingSample[]): HeadingFit | undefined {
  if (samples.length === 0) return undefined;
  const errors = samples.map(sampleError);
  const center = median(errors.map((error) => angleDifference(error, errors[0] ?? 0)));
  const reference = (errors[0] ?? 0) + center;
  const used: number[] = [];
  const rejected: number[] = [];
  errors.forEach((error, index) => {
    const far = Math.abs(angleDifference(error, reference)) > outlierDegrees;
    (samples.length >= 3 && far ? rejected : used).push(index);
  });
  const kept = used.map((index) => errors[index] ?? 0);
  const offset = circularMean(kept);
  const spread = Math.max(...kept.map((error) => Math.abs(angleDifference(error, offset))));
  return { offset: Math.round(offset * 10) / 10, spread, used, rejected };
}

/** Elevation correction from the level and/or vertical captures. */
export function fitPitch(samples: readonly PitchSample[]): PitchFit | undefined {
  if (samples.length === 0) return undefined;
  const offsets = samples.map(({ axis, expected, measured }) =>
    axis === "top" ? expected - measured : measured - expected,
  );
  const offset = offsets.reduce((sum, value) => sum + value, 0) / offsets.length;
  const disagreement = Math.max(...offsets) - Math.min(...offsets);
  return { offset: Math.round(offset * 10) / 10, disagreement };
}

/** One word on how far to trust a heading fit: several agreeing landmarks beat one. */
export function headingQuality(fit: HeadingFit | undefined): CalibrationQuality {
  if (!fit) return "poor";
  if (fit.spread > 10) return "poor";
  if (fit.used.length >= 2 && fit.spread <= 4) return "good";
  return fit.spread <= 6 ? "fair" : "poor";
}

/** Circular mean of raw readings, so a window of samples straddling north averages correctly. */
export function averageHeading(headings: readonly number[]): number {
  return wrapHeading(circularMean(headings));
}

/** The largest spread of a window of readings around its mean; small means the phone was held still. */
export function windowSpread(headings: readonly number[]): number {
  const mean = averageHeading(headings);
  return Math.max(0, ...headings.map((heading) => Math.abs(angleDifference(heading, mean))));
}
