/** Forgiving per-shot scoring based on proportional range and initial heading. */
import { normalizeHeadingDegrees, type GeoPoint } from "./geometry";
import { surfaceDistanceMeters } from "./geodesy";

export const aimScoringRule = "aim-v2" as const;
export const maximumShotScore = 5000;
export type ScoringRule = typeof aimScoringRule;

export interface AimError {
  distancePercent: number;
  headingDegrees: number;
  range: "short" | "long" | "on";
}

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Initial great-circle heading. This is also the heading shown in the aiming globe. */
export function bearingDegrees(from: GeoPoint, to: GeoPoint): number {
  const lat1 = radians(from.latitudeDeg);
  const lat2 = radians(to.latitudeDeg);
  const dLon = radians(to.longitudeDeg - from.longitudeDeg);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return normalizeHeadingDegrees((Math.atan2(y, x) * 180) / Math.PI);
}

function headingError(origin: GeoPoint, target: GeoPoint, heading: number): number {
  // At the antipode every initial direction on the aiming globe is valid.
  const opposite = Math.abs(
    normalizeHeadingDegrees(target.longitudeDeg - origin.longitudeDeg) - 180,
  );
  if (opposite < 1e-8 && Math.abs(origin.latitudeDeg + target.latitudeDeg) < 1e-8) return 0;
  return Math.abs(normalizeHeadingDegrees(heading - bearingDegrees(origin, target) + 180) - 180);
}

export function measureAim(
  origin: GeoPoint,
  target: GeoPoint,
  landing: GeoPoint,
  heading: number,
): AimError {
  const desired = surfaceDistanceMeters(origin, target);
  const difference = surfaceDistanceMeters(origin, landing) - desired;
  return {
    distancePercent: (100 * Math.abs(difference)) / Math.max(1, desired),
    headingDegrees: desired < 1 ? 0 : headingError(origin, target, heading),
    range: difference < 0 ? "short" : difference > 0 ? "long" : "on",
  };
}

/** Each measurement independently earns partial credit: 35% or 30° alone is half credit. */
export function scoreAim(error: Pick<AimError, "distancePercent" | "headingDegrees">): number {
  const distance = 1 / (1 + (error.distancePercent / 35) ** 2);
  const heading = 1 / (1 + (error.headingDegrees / 30) ** 2);
  return Math.round(maximumShotScore * distance * heading);
}
