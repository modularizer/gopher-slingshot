/** Ground range before wrapping at the antipode, shared by the aim display and scorer. */
import { toEcef, type EcefVector, type GeoPoint } from "./geometry";
import type { TrajectorySample } from "./trajectory";

const earthRadiusMeters = 6_371_000;
export const earthCircumferenceMeters = 2 * Math.PI * earthRadiusMeters;

function centralAngle(a: EcefVector, b: EcefVector): number {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = Math.hypot(
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  );
  return Math.atan2(cross, dot);
}

/** Range of the shorter route, in the same units as the trajectory's ground range. */
export function shortGroundTrackMeters(origin: GeoPoint, target: GeoPoint): number {
  return (
    earthRadiusMeters *
    centralAngle(toEcef({ ...origin, heightMeters: 0 }), toEcef({ ...target, heightMeters: 0 }))
  );
}

/** Sum consecutive ground-projected segments; the total can exceed half a lap. */
export function groundTrackMeters(trajectory: readonly TrajectorySample[]): number {
  let angle = 0;
  let previous: EcefVector | undefined;
  for (const sample of trajectory) {
    const current = toEcef(sample.position);
    if (previous) angle += centralAngle(previous, current);
    previous = current;
  }
  return angle * earthRadiusMeters;
}
