/** Flight and tunnel result assembly, including timed events and surface impacts. */
import {
  addEcef,
  ecefDot,
  ecefLength,
  fromEcef,
  scaleEcef,
  subtractEcef,
  upEcef,
  WGS84_MU_M3_PER_S2,
  WGS84_SEMI_MAJOR_AXIS_METERS,
  WGS84_SEMI_MINOR_AXIS_METERS,
} from "./geometry";
import type { EcefVector, GeoPoint } from "./geometry";
import { surfaceDistanceMeters } from "./geodesy";
import { clearanceAt, locateImpact, rk4Step, stepSeconds } from "./integrator";
import type { Clearance, FlightConditions, SimulationState } from "./integrator";
import type { TrajectorySample } from "./trajectory";
import type { ImpactEvent, PhysicalResult, PhysicsModelInfo } from "./physics";

const MAX_STEPS = 18000;
const MAX_FLIGHT_SECONDS = 24 * 3600;
const ESCAPE_DETECTION_RADIUS_METERS = 1e7;
const ESCAPE_RADIUS_METERS = 2e9;
const TUNNEL_SAMPLES = 81;

function sampleAt(state: SimulationState, timeSeconds: number): TrajectorySample {
  return {
    timeSeconds,
    position: fromEcef(state.positionEcefMeters),
    velocityEcefMps: state.velocityEcefMps,
  };
}

function impactFromState(
  state: SimulationState,
  timeSeconds: number,
  clearance: Clearance,
): ImpactEvent {
  const geodetic = fromEcef(state.positionEcefMeters);
  const position: GeoPoint = {
    ...geodetic,
    heightMeters: clearance.groundElevationMeters,
  };
  const up = upEcef(position);
  const vertical = ecefDot(state.velocityEcefMps, up);
  const horizontal = ecefLength(subtractEcef(state.velocityEcefMps, scaleEcef(up, vertical)));
  return {
    timeSeconds,
    position,
    velocityEcefMps: state.velocityEcefMps,
    speedMetersPerSecond: ecefLength(state.velocityEcefMps),
    incidenceAngleDegrees: (Math.atan2(vertical, horizontal) * 180) / Math.PI,
    surface: clearance.surface,
    surfaceElevationMeters: clearance.groundElevationMeters,
  };
}

function finish(
  status: PhysicalResult["status"],
  mode: PhysicalResult["mode"],
  trajectory: TrajectorySample[],
  target: GeoPoint,
  impact: ImpactEvent | null,
  model: PhysicsModelInfo,
  start: GeoPoint,
): PhysicalResult {
  const first = trajectory[0];
  const last = trajectory.at(-1);
  if (!first || !last) throw new RangeError("Empty trajectory");
  const landing = impact?.position ?? null;
  const missMeters = impact ? surfaceDistanceMeters(impact.position, target) : null;
  const reference = surfaceDistanceMeters(first.position, target);
  const score =
    missMeters === null
      ? 0
      : Math.round(5000 * Math.exp(-missMeters / Math.max(1000, reference * 0.18)));
  return {
    status,
    mode,
    start,
    landing,
    trajectory,
    impact,
    missMeters,
    score,
    durationSeconds: last.timeSeconds,
    model,
  };
}

/** Zero-power result with a valid one-sample trajectory. */
export function simulateNoShot(
  mode: PhysicalResult["mode"],
  target: GeoPoint,
  model: PhysicsModelInfo,
  startGeo: GeoPoint,
): PhysicalResult {
  return finish(
    "no-shot",
    mode,
    [{ timeSeconds: 0, position: startGeo, velocityEcefMps: [0, 0, 0] }],
    target,
    null,
    model,
    startGeo,
  );
}

function tunnelExit(start: EcefVector, direction: EcefVector): number {
  const q: EcefVector = [
    start[0] / WGS84_SEMI_MAJOR_AXIS_METERS,
    start[1] / WGS84_SEMI_MAJOR_AXIS_METERS,
    start[2] / WGS84_SEMI_MINOR_AXIS_METERS,
  ];
  const d: EcefVector = [
    direction[0] / WGS84_SEMI_MAJOR_AXIS_METERS,
    direction[1] / WGS84_SEMI_MAJOR_AXIS_METERS,
    direction[2] / WGS84_SEMI_MINOR_AXIS_METERS,
  ];
  const a = ecefDot(d, d);
  const b = 2 * ecefDot(q, d);
  const c = ecefDot(q, q) - 1;
  const discriminant = b * b - 4 * a * c;
  const roots =
    discriminant >= 0
      ? [(-b - Math.sqrt(discriminant)) / (2 * a), (-b + Math.sqrt(discriminant)) / (2 * a)]
      : [];
  return roots[1] ?? Infinity;
}

function tunnelTravel(
  exit: number,
  budget: number | undefined,
): { travel: number; landed: boolean } | null {
  if (budget === undefined)
    return exit > 0 && Number.isFinite(exit) ? { travel: exit, landed: true } : null;
  const landed = exit > 0 && budget >= exit;
  const travel = landed ? exit : budget;
  if (!(travel >= 0) || !Number.isFinite(travel))
    throw new RangeError("Tunnel travel must be finite and non-negative");
  return { travel, landed };
}

/** Straight chord through the WGS84 ellipsoid with a constant-speed temporal sample history. */
export function simulateTunnel(
  start: EcefVector,
  direction: EcefVector,
  distance: number | undefined,
  speedMetersPerSecond: number,
  target: GeoPoint,
  model: PhysicsModelInfo,
  startGeo: GeoPoint,
): PhysicalResult {
  const outcome = tunnelTravel(tunnelExit(start, direction), distance);
  if (!outcome) return simulateNoShot("tunnel", target, model, startGeo);
  const { travel, landed } = outcome;
  const duration = travel / speedMetersPerSecond;
  const velocity = scaleEcef(direction, speedMetersPerSecond);
  const trajectory: TrajectorySample[] = Array.from({ length: TUNNEL_SAMPLES }, (_, index) => {
    const timeSeconds = (duration * index) / (TUNNEL_SAMPLES - 1);
    const position = addEcef(start, direction, speedMetersPerSecond * timeSeconds);
    return {
      timeSeconds,
      position: fromEcef(position),
      velocityEcefMps: velocity,
    };
  });
  const endState: SimulationState = {
    positionEcefMeters: addEcef(start, direction, travel),
    velocityEcefMps: velocity,
  };
  const impact = landed
    ? impactFromState(endState, duration, clearanceAt(endState.positionEcefMeters, null))
    : null;
  return finish(
    landed ? "landed" : "underground",
    "tunnel",
    trajectory,
    target,
    impact,
    model,
    startGeo,
  );
}

/** Bounded central-gravity flight with optional drag and continuous ground impacts. */
export function simulateFlight(
  start: SimulationState,
  target: GeoPoint,
  conditions: FlightConditions,
  model: PhysicsModelInfo,
  startGeo: GeoPoint,
): PhysicalResult {
  const trajectory: TrajectorySample[] = [sampleAt(start, 0)];
  let state = start;
  let timeSeconds = 0;
  for (let step = 0; step < MAX_STEPS; step++) {
    if (timeSeconds >= MAX_FLIGHT_SECONDS) break;
    const clearance = clearanceAt(state.positionEcefMeters, conditions.terrain);
    if (clearance.clearanceMeters < 0) {
      const impact = impactFromState(state, timeSeconds, clearance);
      trajectory.push({
        timeSeconds,
        position: impact.position,
        velocityEcefMps: impact.velocityEcefMps,
      });
      return finish("landed", "flight", trajectory, target, impact, model, startGeo);
    }
    const remaining = MAX_FLIGHT_SECONDS - timeSeconds;
    const dt = Math.min(stepSeconds(state, timeSeconds, conditions, clearance), remaining);
    if (!(dt > 0)) break;
    const next = rk4Step(state, timeSeconds, dt, conditions);
    const nextClearance = clearanceAt(next.positionEcefMeters, conditions.terrain);
    if (nextClearance.clearanceMeters <= 0) {
      const located = locateImpact(state, next, timeSeconds, dt, conditions.terrain);
      const impact = impactFromState(located.state, located.timeSeconds, located.clearance);
      trajectory.push({
        timeSeconds: located.timeSeconds,
        position: impact.position,
        velocityEcefMps: impact.velocityEcefMps,
      });
      return finish("landed", "flight", trajectory, target, impact, model, startGeo);
    }
    timeSeconds += dt;
    state = next;
    trajectory.push(sampleAt(state, timeSeconds));
    const radius = ecefLength(state.positionEcefMeters);
    const specificEnergy =
      0.5 * ecefLength(state.velocityEcefMps) ** 2 - WGS84_MU_M3_PER_S2 / radius;
    if (
      radius > ESCAPE_RADIUS_METERS ||
      (radius > ESCAPE_DETECTION_RADIUS_METERS && specificEnergy > 0)
    )
      return finish("escaped", "flight", trajectory, target, null, model, startGeo);
  }
  return finish("timed-out", "flight", trajectory, target, null, model, startGeo);
}
