/** Deterministic local dugout path for the illustrative underground replay. */
import { Vector3 } from "three";

export const cinematicTunnelSeconds = 8.2;
export const tunnelDigSeconds = 1.28;
export const tunnelClimbSeconds = 5.1;
export const tunnelPopSeconds = 6.04;
export const tunnelLandSeconds = 7.43;

type TunnelKnot = readonly [seconds: number, height: number, forward: number];

const localKnots: readonly TunnelKnot[] = [
  [0.46, -0.67, 1.65],
  [0.88, -1.76, 2.9],
  [1.45, -2.49, 4.55],
  [2.24, -2.83, 7.25],
  [3.19, -2.64, 10.9],
  [4.15, -2.91, 14.4],
  [5.08, -2.42, 17.7],
  [5.62, -1.42, 19.2],
  [5.98, -0.42, 19.96],
  [6.33, 0.97, 20.69],
  [6.62, 1.48, 21.29],
  [6.93, 1.23, 21.89],
  [tunnelLandSeconds, 0.055, 22.8],
];

export interface TunnelRoute {
  surface: number;
  entry: Vector3;
  exit: Vector3;
  end: Vector3;
  sample(time: number, out: Vector3, tangent?: Vector3): Vector3;
}

interface Key {
  seconds: number;
  point: Vector3;
  velocity: Vector3;
}

/** Smooth step with a flat derivative at both ends. */
export function tunnelFade(from: number, to: number, now: number): number {
  const t = Math.max(0, Math.min(1, (now - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

function keyframes(start: Vector3, velocity: Vector3, surface: number): Key[] {
  const points = [
    { seconds: 0, point: start.clone(), velocity: velocity.clone() },
    ...localKnots.map(([seconds, y, z]) => ({
      seconds,
      point: new Vector3(start.x, surface + y, start.z - z),
      velocity: new Vector3(),
    })),
  ];
  for (let i = 1; i < points.length - 1; i++) {
    const before = points[i - 1];
    const key = points[i];
    const after = points[i + 1];
    if (!before || !key || !after) continue;
    key.velocity
      .copy(after.point)
      .sub(before.point)
      .divideScalar(after.seconds - before.seconds);
    if ((key.point.y - before.point.y) * (after.point.y - key.point.y) <= 0) key.velocity.y = 0;
  }
  return points;
}

function hermite(a: Key, b: Key, time: number, out: Vector3, tangent?: Vector3): Vector3 {
  const dt = b.seconds - a.seconds;
  const t = (time - a.seconds) / dt;
  const t2 = t * t;
  const t3 = t2 * t;
  out
    .copy(a.point)
    .multiplyScalar(2 * t3 - 3 * t2 + 1)
    .addScaledVector(a.velocity, dt * (t3 - 2 * t2 + t))
    .addScaledVector(b.point, -2 * t3 + 3 * t2)
    .addScaledVector(b.velocity, dt * (t3 - t2));
  tangent
    ?.copy(a.point)
    .multiplyScalar((6 * t2 - 6 * t) / dt)
    .addScaledVector(a.velocity, 3 * t2 - 4 * t + 1)
    .addScaledVector(b.point, (-6 * t2 + 6 * t) / dt)
    .addScaledVector(b.velocity, 3 * t2 - 2 * t);
  return out;
}

function crossing(
  sample: TunnelRoute["sample"],
  surface: number,
  from: number,
  to: number,
  emerging: boolean,
): Vector3 {
  const out = new Vector3();
  for (let i = 0; i < 24; i++) {
    const mid = (from + to) / 2;
    sample(mid, out);
    if (out.y < surface === emerging) from = mid;
    else to = mid;
  }
  sample((from + to) / 2, out);
  out.y = surface;
  return out;
}

/** Match position and velocity of the close-up at time zero; settle on the same grass at the end. */
export function createTunnelRoute(start: Vector3, velocity: Vector3): TunnelRoute {
  // Steep launches can reach the original surface before the shot hands off. Keep
  // the illustrative cutaway a little below their current feet in that case.
  const surface = Math.min(0, start.y - 0.52);
  const keys = keyframes(start, velocity, surface);
  const end = keys.at(-1)?.point.clone();
  if (!end) throw Error("Missing tunnel endpoint");

  const sample: TunnelRoute["sample"] = (time, out, tangent) => {
    if (time >= tunnelLandSeconds) {
      tangent?.set(0, 0, 0);
      return out.copy(end);
    }
    const clamped = Math.max(0, time);
    const index = keys.findIndex(({ seconds }, i) => i > 0 && clamped <= seconds);
    const a = keys[index - 1];
    const b = keys[index];
    if (!a || !b) throw Error("Missing tunnel segment");
    return hermite(a, b, clamped, out, tangent);
  };

  return {
    surface,
    end,
    entry: crossing(sample, surface, 0, 0.46, false),
    exit: crossing(sample, surface, 5.98, 6.33, true),
    sample,
  };
}

export function tunnelChapter(seconds: number): string {
  if (seconds < tunnelDigSeconds) return "Into the ground";
  if (seconds < tunnelClimbSeconds) return "Digging";
  if (seconds < tunnelPopSeconds) return "Digging back up";
  if (seconds < tunnelLandSeconds) return "Pop out";
  return "Back on the grass";
}
