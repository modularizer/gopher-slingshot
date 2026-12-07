/** Bearings between two points: the great-circle launch heading and the straight-line map direction. */
import type { GeoPoint } from "@gopher/engine";

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

export { bearingDegrees } from "@gopher/engine";

/**
 * Direction of the straight line between two points on a flat (Mercator) map, degrees clockwise
 * from north. Differs from the launch bearing because a path that starts due east on a sphere
 * curves toward the equator; on a long shot the two can be tens of degrees apart.
 */
export function mapBearingDegrees(from: GeoPoint, to: GeoPoint): number {
  const mercator = (lat: number): number => Math.log(Math.tan(Math.PI / 4 + radians(lat) / 2));
  let dLon = to.longitudeDeg - from.longitudeDeg;
  dLon = ((((dLon + 180) % 360) + 360) % 360) - 180;
  const dY = mercator(to.latitudeDeg) - mercator(from.latitudeDeg);
  return ((((Math.atan2(radians(dLon), dY) * 180) / Math.PI) % 360) + 360) % 360;
}
