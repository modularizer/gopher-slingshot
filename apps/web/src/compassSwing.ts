/**
 * A compass swing: instead of one constant heading offset, fit how the phone's heading error
 * changes with the direction it faces, the way a ship's compass is swung. Magnets and steel near
 * the phone bend the field differently at each heading, so the error is a smooth curve over the
 * circle: a constant, a once-round term (hard iron) and a twice-round term (soft iron). More,
 * well-spread landmarks allow more terms; clustered ones fall back to the constant alone, because
 * extrapolating a curve into directions with no data would be worse than no curve.
 *
 * Headings are degrees clockwise from north; the correction is added to the raw heading and is a
 * function of the raw (measured) heading.
 */
import {
  angleDifference,
  fitHeading,
  type HeadingFit,
  type HeadingSample,
} from "./aimCalibrationFit";
import { wrapHeading } from "./controls";

/** [sin θ, cos θ, sin 2θ, cos 2θ] coefficients of the heading-dependent part, degrees. */
export type Harmonics = readonly [number, number, number, number];
export const noHarmonics: Harmonics = [0, 0, 0, 0];

export type SwingOrder = 0 | 1 | 2;

export interface SwingFit extends HeadingFit {
  /** Constant part of the correction, degrees. */
  offset: number;
  harmonics: Harmonics;
  /** 0 = constant only, 1 = plus once-round, 2 = plus twice-round. */
  order: SwingOrder;
  /** Largest empty stretch of the compass between the landmarks used, degrees. */
  largestGap: number;
}

/** Landmarks needed for each order. */
export const landmarksForOrder: Record<SwingOrder, number> = { 0: 1, 1: 4, 2: 6 };
/** A curve is only trusted when no empty stretch of the compass is wider than this. */
const maxGapForOrder: Record<SwingOrder, number> = { 0: 360, 1: 140, 2: 100 };
/** A landmark this far from the fitted curve is set aside as a mistake. */
const outlierDegrees = 15;
const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** The heading-dependent part of the correction at a raw heading. */
export function harmonicTerm(harmonics: Harmonics, measured: number): number {
  const angle = radians(measured);
  const [s1, c1, s2, c2] = harmonics;
  return (
    s1 * Math.sin(angle) +
    c1 * Math.cos(angle) +
    s2 * Math.sin(2 * angle) +
    c2 * Math.cos(2 * angle)
  );
}

/** The true heading for a raw sensor heading under a correction. */
export function correctHeading(offset: number, harmonics: Harmonics, measured: number): number {
  return wrapHeading(measured + offset + harmonicTerm(harmonics, measured));
}

/** Largest empty arc between angles placed on a circle, degrees; 360 for none. */
export function largestGap(angles: readonly number[]): number {
  if (angles.length === 0) return 360;
  const sorted = angles.map(wrapHeading).sort((a, b) => a - b);
  let gap = 0;
  sorted.forEach((angle, index) => {
    const next = sorted[(index + 1) % sorted.length] ?? angle;
    gap = Math.max(gap, sorted.length === 1 ? 360 : wrapHeading(next - angle));
  });
  return gap;
}

/** Middle of the largest empty arc: where to look for the next landmark. */
export function emptiestDirection(angles: readonly number[]): number | undefined {
  if (angles.length === 0) return undefined;
  const sorted = angles.map(wrapHeading).sort((a, b) => a - b);
  let best = { gap: -1, middle: 0 };
  sorted.forEach((angle, index) => {
    const next = sorted[(index + 1) % sorted.length] ?? angle;
    const gap = sorted.length === 1 ? 360 : wrapHeading(next - angle);
    if (gap > best.gap) best = { gap, middle: wrapHeading(angle + gap / 2) };
  });
  return best.middle;
}

function basis(measured: number, order: SwingOrder): number[] {
  const angle = radians(measured);
  const row = [1, Math.sin(angle), Math.cos(angle), Math.sin(2 * angle), Math.cos(2 * angle)];
  return row.slice(0, 1 + 2 * order);
}

const cell = (rows: number[][], row: number, column: number): number => rows[row]?.[column] ?? 0;

/** Index of the row at or below `from` with the largest entry in `column`. */
function pivotRow(rows: number[][], from: number, column: number): number {
  let best = from;
  for (let row = from + 1; row < rows.length; row++) {
    if (Math.abs(cell(rows, row, column)) > Math.abs(cell(rows, best, column))) best = row;
  }
  return best;
}

/** Clear `column` below the pivot row, in place. */
function eliminate(rows: number[][], pivot: number, column: number): void {
  const lead = cell(rows, pivot, column);
  for (let row = pivot + 1; row < rows.length; row++) {
    const factor = cell(rows, row, column) / lead;
    const target = rows[row];
    if (!target) continue;
    for (let k = column; k < target.length; k++)
      target[k] = (target[k] ?? 0) - factor * cell(rows, pivot, k);
  }
}

/** Solve a small linear system by Gaussian elimination; all zeros when it is singular. */
function solve(matrix: number[][], vector: number[]): number[] {
  const size = vector.length;
  const rows = matrix.map((row, index) => [...row, vector[index] ?? 0]);
  for (let column = 0; column < size; column++) {
    const pivot = pivotRow(rows, column, column);
    const chosen = rows[pivot];
    const current = rows[column];
    if (!chosen || !current || Math.abs(cell(rows, pivot, column)) < 1e-12)
      return vector.map(() => 0);
    rows[pivot] = current;
    rows[column] = chosen;
    eliminate(rows, column, column);
  }
  const result = new Array<number>(size).fill(0);
  for (let row = size - 1; row >= 0; row--) {
    let sum = cell(rows, row, size);
    for (let k = row + 1; k < size; k++) sum -= cell(rows, row, k) * (result[k] ?? 0);
    result[row] = sum / cell(rows, row, row);
  }
  return result;
}

/** Least squares for the first `1 + 2·order` terms, lightly damped on the curved terms. */
function leastSquares(measured: readonly number[], errors: readonly number[], order: SwingOrder) {
  const terms = 1 + 2 * order;
  const normal = Array.from({ length: terms }, () => new Array<number>(terms).fill(0));
  const right = new Array<number>(terms).fill(0);
  measured.forEach((heading, index) => {
    const row = basis(heading, order);
    for (let i = 0; i < terms; i++) {
      right[i] = (right[i] ?? 0) + (row[i] ?? 0) * (errors[index] ?? 0);
      for (let j = 0; j < terms; j++) {
        const line = normal[i];
        if (line) line[j] = (line[j] ?? 0) + (row[i] ?? 0) * (row[j] ?? 0);
      }
    }
  });
  for (let i = 1; i < terms; i++) {
    const line = normal[i];
    if (line) line[i] = (line[i] ?? 0) + 0.02;
  }
  return solve(normal, right);
}

function orderFor(measured: readonly number[]): SwingOrder {
  const gap = largestGap(measured);
  if (measured.length >= landmarksForOrder[2] && gap <= maxGapForOrder[2]) return 2;
  if (measured.length >= landmarksForOrder[1] && gap <= maxGapForOrder[1]) return 1;
  return 0;
}

interface Candidate {
  offset: number;
  harmonics: Harmonics;
  order: SwingOrder;
  residuals: number[];
}

function fitOnce(samples: readonly HeadingSample[], indices: readonly number[]): Candidate {
  const picked = indices.map((index) => samples[index]).filter((s) => s !== undefined);
  const measured = picked.map((sample) => sample.measured);
  const order = orderFor(measured);
  const raw = picked.map((sample) => angleDifference(sample.trueBearing, sample.measured));
  // Work relative to the circular mean so errors near ±180° do not tear the fit apart.
  const centre = fitHeading(picked)?.offset ?? 0;
  const errors = raw.map((error) => angleDifference(error, centre));
  const [c0 = 0, s1 = 0, c1 = 0, s2 = 0, c2 = 0] = leastSquares(measured, errors, order);
  const harmonics: Harmonics = [s1, c1, s2, c2];
  const offset = centre + c0;
  const residuals = picked.map((sample, index) => {
    const model = offset + harmonicTerm(harmonics, sample.measured);
    return angleDifference(raw[index] ?? 0, model);
  });
  return { offset, harmonics, order, residuals };
}

const round = (value: number): number => Math.round(value * 100) / 100;

/**
 * Fit the correction curve to landmark sightings, setting aside any that sit far from it.
 * Returns undefined with no sightings.
 */
export function fitSwing(samples: readonly HeadingSample[]): SwingFit | undefined {
  if (samples.length === 0) return undefined;
  let used = samples.map((_, index) => index);
  const rejected: number[] = [];
  let fit = fitOnce(samples, used);
  while (used.length >= 3) {
    const worst = fit.residuals.reduce(
      (best, value, index) => (Math.abs(value) > Math.abs(best.value) ? { value, index } : best),
      { value: 0, index: 0 },
    );
    if (Math.abs(worst.value) <= outlierDegrees) break;
    const dropped = used[worst.index];
    used = used.filter((_, position) => position !== worst.index);
    if (dropped !== undefined) rejected.push(dropped);
    fit = fitOnce(samples, used);
  }
  const measured = used.map((index) => samples[index]?.measured ?? 0);
  const [s1, c1, s2, c2] = fit.harmonics;
  return {
    offset: round(fit.offset),
    harmonics: [round(s1), round(c1), round(s2), round(c2)],
    order: fit.order,
    spread: Math.max(0, ...fit.residuals.map(Math.abs)),
    used,
    rejected: rejected.sort((a, b) => a - b),
    largestGap: largestGap(measured),
  };
}
