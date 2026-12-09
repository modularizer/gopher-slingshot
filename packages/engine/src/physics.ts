/** Deterministic 3D flight/tunnel simulation with time-stamped states and surface impacts. */
import { launchDirection, scaleEcef, toEcef, validatePoint } from "./geometry";
import type { EcefVector, GeoPoint } from "./geometry";
import { standardAtmosphere } from "./atmosphere";
import type { Atmosphere, WindField } from "./atmosphere";
import { groundElevationMeters } from "./terrain";
import type { TerrainProvider } from "./terrain";
import type { FlightConditions } from "./integrator";
import { simulateFlight, simulateNoShot, simulateTunnel } from "./flight";
import {
  aimScoringRule,
  measureAim,
  measureRouteAim,
  routeAimScoringRule,
  scoreAim,
  type AimError,
  type ScoringRule,
} from "./aimScoring";
import { landingMissPercent, landingScoringRule, scoreLanding } from "./landingScoring";
import { longRouteScoringRule, scoreLongRoute } from "./longRouteScoring";
import { groundTrackMeters } from "./groundTrack";
import type { TrajectorySample } from "./trajectory";

/** Launcher-resolved launch intent plus optional projectile aerodynamics. */
export interface PhysicalLaunch {
  azimuthDeg: number;
  elevationDeg: number;
  power: number;
  maxSpeedMetersPerSecond: number;
  maxTunnelMeters: number;
  /** Follow the entire Earth chord for the current game, independent of pull. */
  completeTunnel?: boolean;
  aerodynamics?: {
    /** Mass / (drag coefficient * reference area), kg/m^2. */
    ballisticCoefficientKgPerM2: number;
  };
}

/** Frozen environment for a shot. Terrain and wind must be local, deterministic providers. */
export interface ShotEnvironment {
  terrain?: TerrainProvider;
  atmosphere?: Atmosphere;
  wind?: WindField;
  scoringRule?: ScoringRule | undefined;
}

/** A surface intersection with state, speed and incidence diagnostics. */
export interface ImpactEvent {
  timeSeconds: number;
  position: GeoPoint;
  velocityEcefMps: EcefVector;
  speedMetersPerSecond: number;
  /** Velocity above the local horizon: negative means descending. */
  incidenceAngleDegrees: number;
  surface: "terrain" | "ellipsoid";
  surfaceElevationMeters: number;
}

/** Versioned description of every model input that can change a shot result. */
export interface PhysicsModelInfo {
  id: "ballistic-terrain-v2";
  version: 2;
  drag: boolean;
  terrain: { id: string; version: string } | null;
  atmosphere: { id: string; version: string } | null;
  wind: { id: string; version: string } | null;
}

/** Immutable shot result. Trajectory samples are ordered by time and include velocity. */
export interface PhysicalResult {
  status: "landed" | "underground" | "escaped" | "timed-out" | "no-shot";
  mode: "flight" | "tunnel";
  start: GeoPoint;
  landing: GeoPoint | null;
  trajectory: TrajectorySample[];
  impact: ImpactEvent | null;
  missMeters: number | null;
  score: number;
  aimError?: AimError;
  landingMissPercent?: number;
  longRouteBonus?: number;
  durationSeconds: number;
  model: PhysicsModelInfo;
}

function validateLaunch(shot: PhysicalLaunch): void {
  const values = [
    shot.azimuthDeg,
    shot.elevationDeg,
    shot.power,
    shot.maxSpeedMetersPerSecond,
    shot.maxTunnelMeters,
  ];
  if (!values.every(Number.isFinite)) throw new RangeError("Invalid launch");
  if (shot.power < 0 || shot.power > 1 || Math.abs(shot.elevationDeg) > 90)
    throw new RangeError("Invalid launch");
  if (shot.maxSpeedMetersPerSecond <= 0 || shot.maxTunnelMeters <= 0)
    throw new RangeError("Invalid launch");
  if (shot.aerodynamics) {
    if (
      !Number.isFinite(shot.aerodynamics.ballisticCoefficientKgPerM2) ||
      shot.aerodynamics.ballisticCoefficientKgPerM2 <= 0
    )
      throw new RangeError("Invalid ballistic coefficient");
  }
}

function conditionsFor(shot: PhysicalLaunch, environment: ShotEnvironment): FlightConditions {
  const drag = shot.aerodynamics !== undefined;
  return {
    terrain: environment.terrain ?? null,
    atmosphere: drag ? (environment.atmosphere ?? standardAtmosphere) : null,
    wind: drag ? (environment.wind ?? null) : null,
    ballisticCoefficientKgPerM2: drag
      ? (shot.aerodynamics?.ballisticCoefficientKgPerM2 ?? null)
      : null,
  };
}

function modelInfo(conditions: FlightConditions, used: boolean): PhysicsModelInfo {
  return {
    id: "ballistic-terrain-v2",
    version: 2,
    drag: used && conditions.ballisticCoefficientKgPerM2 !== null && conditions.atmosphere !== null,
    terrain:
      used && conditions.terrain
        ? { id: conditions.terrain.id, version: conditions.terrain.version }
        : null,
    atmosphere:
      used && conditions.atmosphere
        ? {
            id: conditions.atmosphere.id,
            version: conditions.atmosphere.version,
          }
        : null,
    wind:
      used && conditions.wind ? { id: conditions.wind.id, version: conditions.wind.version } : null,
  };
}

function physicalShot(
  origin: GeoPoint,
  target: GeoPoint,
  shot: PhysicalLaunch,
  environment: ShotEnvironment = {},
): PhysicalResult {
  validatePoint(origin);
  validatePoint(target);
  validateLaunch(shot);
  const conditions = conditionsFor(shot, environment);
  const terrain = conditions.terrain;
  const ground = terrain
    ? groundElevationMeters(terrain, origin.latitudeDeg, origin.longitudeDeg)
    : 0;
  const startGeo: GeoPoint = {
    ...origin,
    heightMeters: Math.max(origin.heightMeters, ground) + 2,
  };
  const start = toEcef(startGeo);
  const direction = launchDirection(origin, shot.azimuthDeg, shot.elevationDeg);
  const completeTunnel = shot.completeTunnel === true && shot.elevationDeg < 0;
  if (shot.power === 0 && !completeTunnel) {
    return simulateNoShot(
      shot.elevationDeg < 0 ? "tunnel" : "flight",
      target,
      modelInfo(conditions, false),
      startGeo,
    );
  }
  const speed = shot.maxSpeedMetersPerSecond * Math.sqrt(completeTunnel ? 1 : shot.power);
  if (shot.elevationDeg < 0) {
    return simulateTunnel(
      start,
      direction,
      completeTunnel ? undefined : shot.power * shot.maxTunnelMeters,
      speed,
      target,
      modelInfo(conditions, false),
      startGeo,
    );
  }
  return simulateFlight(
    {
      positionEcefMeters: start,
      velocityEcefMps: scaleEcef(direction, speed),
    },
    target,
    conditions,
    modelInfo(conditions, true),
    startGeo,
  );
}

function landingResult(
  result: PhysicalResult,
  origin: GeoPoint,
  target: GeoPoint,
  allowBonus: boolean,
): PhysicalResult {
  if (result.missMeters === null) return result;
  const missPercent = landingMissPercent(origin, target, result.missMeters);
  const longRouteBonus =
    allowBonus && result.mode === "flight" && result.status === "landed"
      ? scoreLongRoute(origin, target, groundTrackMeters(result.trajectory), result.missMeters)
      : 0;
  return {
    ...result,
    landingMissPercent: missPercent,
    score: scoreLanding(missPercent) + longRouteBonus,
    ...(longRouteBonus > 0 && { longRouteBonus }),
  };
}

/** Simulate a shot, preserving legacy scores for unversioned results. */
export function simulatePhysicalShot(
  origin: GeoPoint,
  target: GeoPoint,
  shot: PhysicalLaunch,
  environment: ShotEnvironment = {},
): PhysicalResult {
  const result = physicalShot(origin, target, shot, environment);
  const rule = environment.scoringRule;
  if (rule === landingScoringRule || rule === longRouteScoringRule)
    return landingResult(result, origin, target, rule === longRouteScoringRule);
  if ((rule !== aimScoringRule && rule !== routeAimScoringRule) || !result.landing) return result;
  const aimError =
    rule === routeAimScoringRule && result.mode === "flight"
      ? measureRouteAim(origin, target, groundTrackMeters(result.trajectory), shot.azimuthDeg)
      : measureAim(origin, target, result.landing, shot.azimuthDeg);
  return { ...result, aimError, score: scoreAim(aimError) };
}

/** Raw, tolerance-adjusted and correction-annotated results for one shot. */
export interface TolerantResult {
  raw: PhysicalResult;
  adjusted: PhysicalResult;
  adjustedLaunch: PhysicalLaunch;
  correction: { azimuthDeg: number; elevationDeg: number };
  algorithm: "grid-v1";
}

interface CandidateState {
  adjusted: PhysicalResult;
  adjustedLaunch: PhysicalLaunch;
  correction: { azimuthDeg: number; elevationDeg: number };
}

function improveCandidate(
  origin: GeoPoint,
  target: GeoPoint,
  launch: PhysicalLaunch,
  azimuthDeg: number,
  elevationDeg: number,
  previous: CandidateState,
  environment: ShotEnvironment,
): CandidateState {
  if (Math.abs(launch.elevationDeg + elevationDeg) > 90) return previous;
  const updatedLaunch = {
    ...launch,
    azimuthDeg: launch.azimuthDeg + azimuthDeg,
    elevationDeg: launch.elevationDeg + elevationDeg,
  };
  if (launch.completeTunnel && launch.elevationDeg < 0 !== updatedLaunch.elevationDeg < 0)
    return previous;
  const candidate = simulatePhysicalShot(origin, target, updatedLaunch, environment);
  const candidateMiss = candidate.missMeters ?? Infinity;
  const bestMiss = previous.adjusted.missMeters ?? Infinity;
  if (candidate.score < previous.adjusted.score) return previous;
  if (candidate.score === previous.adjusted.score && candidateMiss >= bestMiss) return previous;
  return {
    adjusted: candidate,
    adjustedLaunch: updatedLaunch,
    correction: { azimuthDeg, elevationDeg },
  };
}

function withoutLongRouteBonus(result: PhysicalResult): PhysicalResult {
  if (!result.longRouteBonus) return result;
  const base = { ...result, score: result.score - result.longRouteBonus };
  delete base.longRouteBonus;
  return base;
}

function withLongRouteBonus(result: PhysicalResult, bonus: number | undefined): PhysicalResult {
  return bonus ? { ...result, score: result.score + bonus, longRouteBonus: bonus } : result;
}

function toleranceEnvironment(environment: ShotEnvironment): ShotEnvironment {
  return environment.scoringRule === longRouteScoringRule
    ? { ...environment, scoringRule: landingScoringRule }
    : environment;
}

/** Configurable best-of-directional tolerance; never adjusts power, origin or launcher. */
export function simulateWithTolerance(
  origin: GeoPoint,
  target: GeoPoint,
  launch: PhysicalLaunch,
  toleranceDegrees: number,
  environment: ShotEnvironment = {},
): TolerantResult {
  if (!Number.isFinite(toleranceDegrees) || toleranceDegrees < 0 || toleranceDegrees > 5) {
    throw new RangeError("Tolerance must be 0..5 degrees");
  }
  const raw = simulatePhysicalShot(origin, target, launch, environment);
  // Aim tolerance can improve the base score, never manufacture a long-route bonus.
  const candidateEnvironment = toleranceEnvironment(environment);
  let best: CandidateState = {
    adjusted: withoutLongRouteBonus(raw),
    adjustedLaunch: launch,
    correction: { azimuthDeg: 0, elevationDeg: 0 },
  };
  const offsets = [-1, -0.5, 0, 0.5, 1];
  for (const azimuth of offsets)
    for (const elevation of offsets) {
      if (azimuth * azimuth + elevation * elevation > 1 || (azimuth === 0 && elevation === 0))
        continue;
      best = improveCandidate(
        origin,
        target,
        launch,
        azimuth * toleranceDegrees,
        elevation * toleranceDegrees,
        best,
        candidateEnvironment,
      );
    }
  const adjusted = withLongRouteBonus(best.adjusted, raw.longRouteBonus);
  return { raw, ...best, adjusted, algorithm: "grid-v1" };
}
