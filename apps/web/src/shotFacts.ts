/** Fired and true distance/heading for a shot, in the units the aim screen shows. */
import {
  groundTrackMeters,
  surfaceDistanceMeters,
  type AimError,
  type GeoPoint,
} from "@gopher/engine";
import { simulateAim } from "./aimPreview";
import { bearingDegrees } from "./bearing";
import { launchers } from "./locations";
import { displayRange } from "./rangeIntent";
import type { ShotCommand } from "./room";

const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;

export function headingLabel(degrees: number, decimals = 0): string {
  const wrapped = ((degrees % 360) + 360) % 360;
  const point = points[Math.round(wrapped / 45) % 8] ?? "N";
  return `${wrapped.toFixed(decimals)}° ${point}`;
}

export interface ShotFact {
  /** Absent for a dig, whose pull is not a distance. */
  miles: string | undefined;
  /** The direction to face to launch there: the heading at launch. */
  heading: string;
}

/** Where the shot really landed, from the same raw simulation the game scores. */
export function firedFact(launch: ShotCommand, origin: GeoPoint): ShotFact {
  const launcher = launchers.find(({ id }) => id === launch.launcherId);
  const aimed = { miles: undefined, heading: headingLabel(launch.azimuthDeg, 1) };
  if (!launcher || launch.elevationDeg < 0) return aimed;
  const flight = simulateAim(
    origin,
    launcher,
    launch.azimuthDeg,
    launch.elevationDeg,
    launch.power * 100,
  );
  if (!flight.impact) return aimed;
  return {
    miles: displayRange(groundTrackMeters(flight.trajectory)),
    heading: headingLabel(launch.azimuthDeg, 1),
  };
}

export function correctFact(origin: GeoPoint, target: GeoPoint): ShotFact {
  return {
    miles: displayRange(surfaceDistanceMeters(origin, target)),
    heading: headingLabel(bearingDegrees(origin, target), 1),
  };
}

/** The two lines of the personal result card; the fired line needs a shot to describe. */
export function resultFacts(
  launch: ShotCommand | undefined,
  origin: GeoPoint,
  target: GeoPoint,
  reference?: AimError["reference"],
) {
  return {
    fired: launch ? firedFact(launch, origin) : undefined,
    correct: reference
      ? {
          miles: displayRange(reference.distanceMeters),
          heading: headingLabel(reference.heading, 1),
        }
      : correctFact(origin, target),
  };
}
