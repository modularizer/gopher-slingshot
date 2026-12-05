/** Bounded RK4 flight integration with gravity, altitude-aware drag and continuous impacts. */
import { fromEcef, WGS84_MU_M3_PER_S2, ecefLength } from "./geometry";
import type { EcefVector } from "./geometry";
import type { Atmosphere, WindField } from "./atmosphere";
import { groundElevationMeters } from "./terrain";
import type { TerrainProvider } from "./terrain";
import { interpolateTrajectoryState } from "./trajectory";
import type { CartesianTrajectoryState } from "./trajectory";

/** Frozen flight conditions; no wall clock, network or ambient state is read here. */
export interface FlightConditions {
  readonly terrain: TerrainProvider | null;
  readonly atmosphere: Atmosphere | null;
  readonly wind: WindField | null;
  readonly ballisticCoefficientKgPerM2: number | null;
}

/** Cartesian state of the projectile during integration. */
export interface SimulationState {
  positionEcefMeters: EcefVector;
  velocityEcefMps: EcefVector;
}

/** Signed distance above the ground surface and the surface kind at that point. */
export interface Clearance {
  clearanceMeters: number;
  groundElevationMeters: number;
  surface: "terrain" | "ellipsoid";
}

const ZERO: EcefVector = [0, 0, 0];
const MIN_STEP_SECONDS = 0.001;
const MAX_STEP_SECONDS = 30;
const TERRAIN_PROBE_METERS = 250;
const TERRAIN_APPROACH_METERS = 10000;

function subtract(a: EcefVector, b: EcefVector): EcefVector {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function gravitationalAcceleration(position: EcefVector): EcefVector {
  const radius = ecefLength(position);
  if (!(radius > 0) || !Number.isFinite(radius)) throw new RangeError("Invalid ECEF position");
  const factor = -WGS84_MU_M3_PER_S2 / (radius * radius * radius);
  return [position[0] * factor, position[1] * factor, position[2] * factor];
}

function dragActive(conditions: FlightConditions): boolean {
  return (
    conditions.ballisticCoefficientKgPerM2 !== null &&
    conditions.atmosphere !== null &&
    conditions.ballisticCoefficientKgPerM2 > 0
  );
}

function windVector(
  state: SimulationState,
  timeSeconds: number,
  conditions: FlightConditions,
): EcefVector {
  const wind = conditions.wind?.windEcefMps(state.positionEcefMeters, timeSeconds) ?? ZERO;
  if (!wind.every(Number.isFinite)) throw new RangeError("Wind field returned a non-finite vector");
  return wind;
}

function dragAcceleration(
  state: SimulationState,
  timeSeconds: number,
  conditions: FlightConditions,
): EcefVector {
  if (!dragActive(conditions)) return ZERO;
  const atmosphere = conditions.atmosphere;
  const ballisticCoefficient = conditions.ballisticCoefficientKgPerM2;
  if (!atmosphere || ballisticCoefficient === null) return ZERO;
  const heightMeters = fromEcef(state.positionEcefMeters).heightMeters;
  const density = atmosphere.densityKgPerM3(heightMeters);
  if (!Number.isFinite(density) || density < 0)
    throw new RangeError("Atmosphere returned an invalid density");
  if (density === 0) return ZERO;
  const relative = subtract(state.velocityEcefMps, windVector(state, timeSeconds, conditions));
  const relativeSpeed = ecefLength(relative);
  if (relativeSpeed === 0) return ZERO;
  const factor = (0.5 * density * relativeSpeed) / ballisticCoefficient;
  return [-relative[0] * factor, -relative[1] * factor, -relative[2] * factor];
}

function acceleration(
  state: SimulationState,
  timeSeconds: number,
  conditions: FlightConditions,
): EcefVector {
  const gravity = gravitationalAcceleration(state.positionEcefMeters);
  const drag = dragAcceleration(state, timeSeconds, conditions);
  return [gravity[0] + drag[0], gravity[1] + drag[1], gravity[2] + drag[2]];
}

/** One classical fourth-order Runge-Kutta step including drag and optional time-varying wind. */
export function rk4Step(
  state: SimulationState,
  timeSeconds: number,
  dt: number,
  conditions: FlightConditions,
): SimulationState {
  if (!(dt > 0) || !Number.isFinite(dt)) throw new RangeError("Integration step must be positive");
  const position = state.positionEcefMeters;
  const velocity = state.velocityEcefMps;
  const a1 = acceleration(state, timeSeconds, conditions);
  const p2: EcefVector = [
    position[0] + velocity[0] * (dt / 2),
    position[1] + velocity[1] * (dt / 2),
    position[2] + velocity[2] * (dt / 2),
  ];
  const v2: EcefVector = [
    velocity[0] + a1[0] * (dt / 2),
    velocity[1] + a1[1] * (dt / 2),
    velocity[2] + a1[2] * (dt / 2),
  ];
  const a2 = acceleration(
    { positionEcefMeters: p2, velocityEcefMps: v2 },
    timeSeconds + dt / 2,
    conditions,
  );
  const p3: EcefVector = [
    position[0] + v2[0] * (dt / 2),
    position[1] + v2[1] * (dt / 2),
    position[2] + v2[2] * (dt / 2),
  ];
  const v3: EcefVector = [
    velocity[0] + a2[0] * (dt / 2),
    velocity[1] + a2[1] * (dt / 2),
    velocity[2] + a2[2] * (dt / 2),
  ];
  const a3 = acceleration(
    { positionEcefMeters: p3, velocityEcefMps: v3 },
    timeSeconds + dt / 2,
    conditions,
  );
  const p4: EcefVector = [
    position[0] + v3[0] * dt,
    position[1] + v3[1] * dt,
    position[2] + v3[2] * dt,
  ];
  const v4: EcefVector = [
    velocity[0] + a3[0] * dt,
    velocity[1] + a3[1] * dt,
    velocity[2] + a3[2] * dt,
  ];
  const a4 = acceleration(
    { positionEcefMeters: p4, velocityEcefMps: v4 },
    timeSeconds + dt,
    conditions,
  );
  return {
    positionEcefMeters: [
      position[0] + (dt / 6) * (velocity[0] + 2 * v2[0] + 2 * v3[0] + v4[0]),
      position[1] + (dt / 6) * (velocity[1] + 2 * v2[1] + 2 * v3[1] + v4[1]),
      position[2] + (dt / 6) * (velocity[2] + 2 * v2[2] + 2 * v3[2] + v4[2]),
    ],
    velocityEcefMps: [
      velocity[0] + (dt / 6) * (a1[0] + 2 * a2[0] + 2 * a3[0] + a4[0]),
      velocity[1] + (dt / 6) * (a1[1] + 2 * a2[1] + 2 * a3[1] + a4[1]),
      velocity[2] + (dt / 6) * (a1[2] + 2 * a2[2] + 2 * a3[2] + a4[2]),
    ],
  };
}

/** Signed clearance above local ground; negative means the state has crossed the surface. */
export function clearanceAt(position: EcefVector, terrain: TerrainProvider | null): Clearance {
  const geodetic = fromEcef(position);
  const groundElevation = groundElevationMeters(
    terrain ?? undefined,
    geodetic.latitudeDeg,
    geodetic.longitudeDeg,
  );
  return {
    clearanceMeters: geodetic.heightMeters - groundElevation,
    groundElevationMeters: groundElevation,
    surface: groundElevation > 0 ? "terrain" : "ellipsoid",
  };
}

function terrainStepCap(
  speed: number,
  clearance: Clearance,
  terrain: TerrainProvider | null,
): number {
  if (!terrain) return Infinity;
  if (clearance.clearanceMeters < 2000) return TERRAIN_PROBE_METERS / Math.max(1, speed);
  if (clearance.clearanceMeters < TERRAIN_APPROACH_METERS) return 1000 / Math.max(1, speed);
  return Infinity;
}

function dragStepCap(
  state: SimulationState,
  timeSeconds: number,
  conditions: FlightConditions,
  heightMeters: number,
): number {
  if (!dragActive(conditions)) return Infinity;
  const atmosphere = conditions.atmosphere;
  const ballisticCoefficient = conditions.ballisticCoefficientKgPerM2;
  if (!atmosphere || ballisticCoefficient === null) return Infinity;
  const density = atmosphere.densityKgPerM3(heightMeters);
  const relativeSpeed = ecefLength(
    subtract(state.velocityEcefMps, windVector(state, timeSeconds, conditions)),
  );
  const dragMagnitude = (0.5 * density * relativeSpeed * relativeSpeed) / ballisticCoefficient;
  if (!(dragMagnitude > 0)) return Infinity;
  return (0.2 * relativeSpeed) / dragMagnitude;
}

/** Choose a bounded adaptive step from speed, drag and proximity to relief. */
export function stepSeconds(
  state: SimulationState,
  timeSeconds: number,
  conditions: FlightConditions,
  clearance: Clearance,
): number {
  const speed = ecefLength(state.velocityEcefMps);
  const heightMeters = fromEcef(state.positionEcefMeters).heightMeters;
  const base = Math.max(
    0.02,
    Math.min(MAX_STEP_SECONDS, 20000 / Math.max(1, speed), heightMeters < 1000 ? 0.2 : 60),
  );
  const seconds = Math.min(
    base,
    terrainStepCap(speed, clearance, conditions.terrain),
    dragStepCap(state, timeSeconds, conditions, heightMeters),
  );
  return Math.max(MIN_STEP_SECONDS, Math.min(MAX_STEP_SECONDS, seconds));
}

function cartesian(state: SimulationState, timeSeconds: number): CartesianTrajectoryState {
  return {
    timeSeconds,
    positionEcefMeters: state.positionEcefMeters,
    velocityEcefMps: state.velocityEcefMps,
  };
}

/**
 * Locate the first ground or ellipsoid crossing on a step segment using bounded bisection
 * over cubic Hermite positions. The returned state is on the above-ground side of the root.
 */
export function locateImpact(
  before: SimulationState,
  after: SimulationState,
  startTimeSeconds: number,
  dt: number,
  terrain: TerrainProvider | null,
): { state: SimulationState; timeSeconds: number; clearance: Clearance } {
  const from = cartesian(before, startTimeSeconds);
  const to = cartesian(after, startTimeSeconds + dt);
  let low = 0;
  let high = 1;
  for (let iteration = 0; iteration < 48; iteration++) {
    const middle = (low + high) / 2;
    const candidate = interpolateTrajectoryState(from, to, middle);
    if (clearanceAt(candidate.positionEcefMeters, terrain).clearanceMeters >= 0) low = middle;
    else high = middle;
  }
  const stateAtImpact = interpolateTrajectoryState(from, to, low);
  return {
    state: {
      positionEcefMeters: stateAtImpact.positionEcefMeters,
      velocityEcefMps: stateAtImpact.velocityEcefMps,
    },
    timeSeconds: startTimeSeconds + dt * low,
    clearance: clearanceAt(stateAtImpact.positionEcefMeters, terrain),
  };
}
