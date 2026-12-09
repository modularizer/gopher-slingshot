/** Forgiving per-shot scoring based on proportional range and initial heading. */
import { normalizeHeadingDegrees, type GeoPoint } from "./geometry";
import type { landingScoringRule } from "./landingScoring";
import type { longRouteScoringRule } from "./longRouteScoring";
import { surfaceDistanceMeters } from "./geodesy";
import { earthCircumferenceMeters, shortGroundTrackMeters } from "./groundTrack";

export const aimScoringRule = "aim-v2" as const;
export const routeAimScoringRule = "aim-v3" as const;
export const maximumShotScore = 5000;
export type ScoringRule =
  | typeof aimScoringRule
  | typeof routeAimScoringRule
  | typeof landingScoringRule
  | typeof longRouteScoringRule;

export interface AimError {
  distancePercent: number;
  headingDegrees: number;
  range: "short" | "long" | "on";
  /** The target distance and heading of the route this flight was scored against. */
  reference?: { distanceMeters: number; heading: number };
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

const headingDifference = (a: number, b: number): number =>
  Math.abs(normalizeHeadingDegrees(a - b + 180) - 180);

function isAntipode(origin: GeoPoint, target: GeoPoint): boolean {
  // At the antipode every initial direction on the aiming globe is valid.
  const opposite = Math.abs(
    normalizeHeadingDegrees(target.longitudeDeg - origin.longitudeDeg) - 180,
  );
  return opposite < 1e-8 && Math.abs(origin.latitudeDeg + target.latitudeDeg) < 1e-8;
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
    headingDegrees:
      desired < 1 || isAntipode(origin, target)
        ? 0
        : headingDifference(heading, bearingDegrees(origin, target)),
    range: difference < 0 ? "short" : difference > 0 ? "long" : "on",
  };
}

/** Compare both routes as a distance/heading pair, using the actual unwrapped flight range. */
export function measureRouteAim(
  origin: GeoPoint,
  target: GeoPoint,
  traveled: number,
  heading: number,
): AimError {
  const short = shortGroundTrackMeters(origin, target);
  const direction = bearingDegrees(origin, target);
  const anyHeading = short < 1 || isAntipode(origin, target);
  function measure(base: number, course: number): AimError {
    const laps = Math.max(0, Math.round((traveled - base) / earthCircumferenceMeters));
    const desired = base + laps * earthCircumferenceMeters;
    const difference = traveled - desired;
    return {
      distancePercent: (100 * Math.abs(difference)) / Math.max(1, desired),
      headingDegrees: anyHeading ? 0 : headingDifference(heading, course),
      range: difference < 0 ? "short" : difference > 0 ? "long" : "on",
      reference: { distanceMeters: desired, heading: anyHeading ? heading : course },
    };
  }
  const direct = measure(short, direction);
  const around = measure(
    earthCircumferenceMeters - short,
    normalizeHeadingDegrees(direction + 180),
  );
  return aimCredit(around) > aimCredit(direct) ? around : direct;
}

function aimCredit({
  distancePercent,
  headingDegrees,
}: Pick<AimError, "distancePercent" | "headingDegrees">): number {
  return (1 / (1 + (distancePercent / 35) ** 2)) * (1 / (1 + (headingDegrees / 30) ** 2));
}

/** Each measurement independently earns partial credit: 35% or 30° alone is half credit. */
export function scoreAim(error: Pick<AimError, "distancePercent" | "headingDegrees">): number {
  const distance = 1 / (1 + (error.distancePercent / 35) ** 2);
  const heading = 1 / (1 + (error.headingDegrees / 30) ** 2);
  return Math.round(maximumShotScore * distance * heading);
}
