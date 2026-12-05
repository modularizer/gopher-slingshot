/** Time-parameterized trajectory samples and cubic Hermite state interpolation. */
import { fromEcef, toEcef, validatePoint } from "./geometry";
import type { EcefVector, GeoPoint } from "./geometry";

/** One state of a shot at an explicit time. Velocity is Earth-fixed (ECEF) m/s. */
export interface TrajectorySample {
  timeSeconds: number;
  position: GeoPoint;
  velocityEcefMps: EcefVector;
}

/** Cartesian state used internally for interpolation and event location. */
export interface CartesianTrajectoryState {
  timeSeconds: number;
  positionEcefMeters: EcefVector;
  velocityEcefMps: EcefVector;
}

function validateSample(sample: TrajectorySample): void {
  if (!Number.isFinite(sample.timeSeconds) || sample.timeSeconds < 0)
    throw new RangeError("Trajectory time must be finite and non-negative");
  validatePoint(sample.position);
  if (!sample.velocityEcefMps.every(Number.isFinite))
    throw new RangeError("Trajectory velocity must be finite");
}

/** Validate a non-empty, time-sorted trajectory. */
export function validateTrajectory(trajectory: readonly TrajectorySample[]): void {
  if (trajectory.length === 0) throw new RangeError("Trajectory must not be empty");
  let previous = -Infinity;
  for (const sample of trajectory) {
    validateSample(sample);
    if (sample.timeSeconds < previous)
      throw new RangeError("Trajectory samples must be ordered by time");
    previous = sample.timeSeconds;
  }
}

function cartesian(sample: TrajectorySample): CartesianTrajectoryState {
  return {
    timeSeconds: sample.timeSeconds,
    positionEcefMeters: toEcef(sample.position),
    velocityEcefMps: sample.velocityEcefMps,
  };
}

/**
 * Interpolate position and velocity with cubic Hermite blending.
 * Endpoint positions and velocities are exact; interior states are consistent derivatives.
 */
export function interpolateTrajectoryState(
  from: CartesianTrajectoryState,
  to: CartesianTrajectoryState,
  fraction: number,
): CartesianTrajectoryState {
  if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1)
    throw new RangeError("Interpolation fraction must be in [0, 1]");
  const dt = to.timeSeconds - from.timeSeconds;
  if (!(dt > 0)) {
    if (dt === 0) return from;
    throw new RangeError("Trajectory times must increase");
  }
  const s = fraction;
  const s2 = s * s;
  const s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  const position: EcefVector = [
    h00 * from.positionEcefMeters[0] +
      h10 * dt * from.velocityEcefMps[0] +
      h01 * to.positionEcefMeters[0] +
      h11 * dt * to.velocityEcefMps[0],
    h00 * from.positionEcefMeters[1] +
      h10 * dt * from.velocityEcefMps[1] +
      h01 * to.positionEcefMeters[1] +
      h11 * dt * to.velocityEcefMps[1],
    h00 * from.positionEcefMeters[2] +
      h10 * dt * from.velocityEcefMps[2] +
      h01 * to.positionEcefMeters[2] +
      h11 * dt * to.velocityEcefMps[2],
  ];
  const d00 = (6 * s2 - 6 * s) / dt;
  const d10 = 3 * s2 - 4 * s + 1;
  const d01 = (-6 * s2 + 6 * s) / dt;
  const d11 = 3 * s2 - 2 * s;
  const velocity: EcefVector = [
    d00 * from.positionEcefMeters[0] +
      d10 * from.velocityEcefMps[0] +
      d01 * to.positionEcefMeters[0] +
      d11 * to.velocityEcefMps[0],
    d00 * from.positionEcefMeters[1] +
      d10 * from.velocityEcefMps[1] +
      d01 * to.positionEcefMeters[1] +
      d11 * to.velocityEcefMps[1],
    d00 * from.positionEcefMeters[2] +
      d10 * from.velocityEcefMps[2] +
      d01 * to.positionEcefMeters[2] +
      d11 * to.velocityEcefMps[2],
  ];
  return {
    timeSeconds: from.timeSeconds + dt * fraction,
    positionEcefMeters: position,
    velocityEcefMps: velocity,
  };
}

/** Total duration represented by a trajectory. */
export function trajectoryEndTime(trajectory: readonly TrajectorySample[]): number {
  const last = trajectory.at(-1);
  if (!last) throw new RangeError("Trajectory must not be empty");
  return last.timeSeconds;
}

function surroundingSamples(
  trajectory: readonly TrajectorySample[],
  timeSeconds: number,
): { from: TrajectorySample; to: TrajectorySample } {
  let low = 0;
  let high = trajectory.length - 1;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    const sample = trajectory[middle];
    if (!sample) throw new RangeError("Trajectory index out of range");
    if (sample.timeSeconds <= timeSeconds) low = middle;
    else high = middle;
  }
  const from = trajectory[low];
  const to = trajectory[high];
  if (!from || !to) throw new RangeError("Trajectory index out of range");
  return { from, to };
}

/**
 * Query the state at any time in the trajectory. Times outside the interval are clamped;
 * the returned state uses Hermite interpolation between the surrounding samples.
 */
export function sampleTrajectory(
  trajectory: readonly TrajectorySample[],
  timeSeconds: number,
): TrajectorySample {
  validateTrajectory(trajectory);
  if (!Number.isFinite(timeSeconds)) throw new RangeError("Query time must be finite");
  const first = trajectory[0];
  const last = trajectory.at(-1);
  if (!first || !last) throw new RangeError("Trajectory must not be empty");
  if (timeSeconds <= first.timeSeconds) return first;
  if (timeSeconds >= last.timeSeconds) return last;
  const { from, to } = surroundingSamples(trajectory, timeSeconds);
  if (to.timeSeconds === from.timeSeconds) return to;
  const fraction = (timeSeconds - from.timeSeconds) / (to.timeSeconds - from.timeSeconds);
  const state = interpolateTrajectoryState(cartesian(from), cartesian(to), fraction);
  return {
    timeSeconds: state.timeSeconds,
    position: fromEcef(state.positionEcefMeters),
    velocityEcefMps: state.velocityEcefMps,
  };
}
