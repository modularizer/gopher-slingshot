/** Project the same target-relative miss from a public distance baseline, without the private shot. */
import {
  bearingDegrees,
  normalizeHeadingDegrees,
  surfaceDistanceMeters,
  type GeoPoint,
  type PhysicalResult,
} from "@gopher/engine";

const rad = Math.PI / 180;
const oppositeSweep = Math.PI - 1e-8;

export interface PublicMiss {
  /** Real target miss as a percentage of the real shorter distance to the target. */
  percent: number;
  /** Direction from the target toward the miss, rounded to the displayed precision. */
  bearingDeg?: number;
}

function destination(target: GeoPoint, bearing: number, sweep: number): GeoPoint {
  const turn = bearing * rad;
  const lat = target.latitudeDeg * rad;
  const next = Math.asin(
    Math.sin(lat) * Math.cos(sweep) + Math.cos(lat) * Math.sin(sweep) * Math.cos(turn),
  );
  const lon =
    target.longitudeDeg +
    Math.atan2(
      Math.sin(turn) * Math.sin(sweep) * Math.cos(lat),
      Math.cos(sweep) - Math.sin(lat) * Math.sin(next),
    ) /
      rad;
  return {
    latitudeDeg: next / rad,
    longitudeDeg: normalizeHeadingDegrees(lon + 180) - 180,
    heightMeters: 0,
  };
}

/** Maintain the game compass bearing while matching its WGS84 distance metric. */
function pointAtMiss(target: GeoPoint, bearing: number, meters: number): GeoPoint {
  const opposite = destination(target, bearing, oppositeSweep);
  if (meters >= surfaceDistanceMeters(target, opposite)) return opposite;
  let lo = 0;
  let hi = oppositeSweep;
  for (let step = 0; step < 40; step++) {
    const mid = (lo + hi) / 2;
    const point = destination(target, bearing, mid);
    if (surfaceDistanceMeters(target, point) < meters) lo = mid;
    else hi = mid;
  }
  return destination(target, bearing, (lo + hi) / 2);
}

export function projectPrivateShot(result: PhysicalResult, target: GeoPoint, standIn: GeoPoint) {
  if (!result.landing) return undefined;
  const meters = result.missMeters ?? surfaceDistanceMeters(target, result.landing);
  const percent =
    result.landingMissPercent ??
    (100 * meters) / Math.max(1, surfaceDistanceMeters(result.start, target));
  if (meters < 1e-5) return { landing: target, miss: { percent } satisfies PublicMiss };
  const bearingDeg = normalizeHeadingDegrees(
    Math.round(bearingDegrees(target, result.landing) * 10) / 10,
  );
  const publicBaseline = Math.max(1, surfaceDistanceMeters(standIn, target));
  return {
    landing: pointAtMiss(target, bearingDeg, (percent / 100) * publicBaseline),
    miss: { percent, bearingDeg } satisfies PublicMiss,
  };
}
