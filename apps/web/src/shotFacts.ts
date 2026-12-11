/** Fired and true distance/heading for a shot, in the units the aim screen shows. */
import {
  aimAt,
  groundTrackMeters,
  surfaceDistanceMeters,
  type AimError,
  type GeoPoint,
  type PhysicalResult,
} from "@gopher/engine";
import { simulateAim } from "./aimPreview";
import { bearingDegrees } from "./bearing";
import { launchers } from "./locations";
import { displayRange } from "./rangeIntent";
import type { ShotCommand } from "./room";
import type { IdealLaunch } from "./useIdealLaunch";

const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;

export function headingLabel(degrees: number, decimals = 0): string {
  const wrapped = ((degrees % 360) + 360) % 360;
  const point = points[Math.round(wrapped / 45) % 8] ?? "N";
  return `${wrapped.toFixed(decimals)}° ${point}`;
}

export interface ShotFact {
  /** Ground-track distance for launches; chord distance for digs. */
  miles: string | undefined;
  /** The direction to face to launch there: the heading at launch. */
  heading: string;
  down?: string;
}

/** Where the shot really landed, from the same raw simulation the game scores. */
export function firedFact(launch: ShotCommand, origin: GeoPoint): ShotFact {
  const launcher = launchers.find(({ id }) => id === launch.launcherId);
  const aimed = { miles: undefined, heading: headingLabel(launch.azimuthDeg, 1) };
  if (launch.elevationDeg < 0) return actualDigFact(launch, rawDig(launch, origin));
  if (!launcher) return aimed;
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

function downLabel(elevation: number): string {
  const degrees = Math.abs(elevation);
  return degrees < 0.05 ? "<0.1° down" : `${degrees.toFixed(1)}° down`;
}

function rawDig(launch: ShotCommand, origin: GeoPoint): PhysicalResult | undefined {
  const launcher = launchers.find(({ id }) => id === launch.launcherId);
  if (!launcher) return undefined;
  return simulateAim(
    origin,
    launcher,
    launch.azimuthDeg,
    launch.elevationDeg,
    launch.power * 100,
    undefined,
    true,
  );
}

function actualDigFact(launch: ShotCommand, raw: PhysicalResult | undefined): ShotFact {
  const end = raw?.trajectory.at(-1)?.position;
  return {
    miles:
      raw && end && raw.status !== "no-shot"
        ? displayRange(aimAt(raw.start, end).distanceMeters)
        : undefined,
    heading: headingLabel(launch.azimuthDeg, 1),
    down: downLabel(launch.elevationDeg),
  };
}

/** The straight line to the target's position on the engine's tunnel-exit surface. */
export function idealDigDirection(start: GeoPoint, target: GeoPoint) {
  return aimAt(start, { ...target, heightMeters: 0 });
}

export function digFacts(
  launch: ShotCommand,
  origin: GeoPoint,
  target: GeoPoint,
  raw?: PhysicalResult,
): { fired: ShotFact; correct: ShotFact } {
  const shot = raw ?? rawDig(launch, origin);
  const ideal = idealDigDirection(shot?.start ?? origin, target);
  return {
    fired: actualDigFact(launch, shot),
    correct: {
      miles: displayRange(ideal.distanceMeters),
      heading: ideal.elevationDeg <= -89.95 ? "Any heading" : headingLabel(ideal.azimuthDeg, 1),
      down: downLabel(ideal.elevationDeg),
    },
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
  raw?: PhysicalResult,
) {
  if (launch && launch.elevationDeg < 0) return digFacts(launch, origin, target, raw);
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

/** The replay and recap must use the same raw distance and solved launch angle. */
export function aimComparisonFacts(
  launch: ShotCommand,
  origin: GeoPoint,
  target: GeoPoint,
  raw: PhysicalResult,
  ideal?: IdealLaunch,
): { fired: ShotFact; correct: ShotFact } {
  if (raw.mode === "tunnel") return digFacts(launch, origin, target, raw);
  const up = (elevation: number): string => `${elevation.toFixed(1)}° up`;
  return {
    fired: {
      heading:
        Math.abs(launch.elevationDeg) >= 89.95 ? "Any heading" : headingLabel(launch.azimuthDeg, 1),
      down: up(launch.elevationDeg),
      miles: raw.impact ? displayRange(groundTrackMeters(raw.trajectory)) : undefined,
    },
    correct: {
      ...(ideal
        ? { heading: headingLabel(ideal.heading, 1), miles: displayRange(ideal.meters) }
        : correctFact(origin, target)),
      down: ideal?.pending
        ? "Calculating angle…"
        : ideal?.elevation === undefined
          ? "Loft unavailable"
          : up(ideal.elevation),
    },
  };
}
