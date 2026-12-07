/** Route-neutral scoring: only landing miss relative to the original target distance counts. */
import { maximumShotScore } from "./aimScoring";
import { surfaceDistanceMeters } from "./geodesy";
import type { GeoPoint } from "./geometry";

export const landingScoringRule = "landing-v4" as const;
const halfCreditMissPercent = 35;

/** Use the shortest origin-to-target surface distance as the same baseline for every route. */
export function landingMissPercent(origin: GeoPoint, target: GeoPoint, missMeters: number): number {
  return (100 * missMeters) / Math.max(1, surfaceDistanceMeters(origin, target));
}

export function scoreLanding(missPercent: number): number {
  return Math.round(maximumShotScore / (1 + (missPercent / halfCreditMissPercent) ** 2));
}
