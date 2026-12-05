/** Bearings between two points: the great-circle launch heading and the straight-line map direction. */
import type { GeoPoint } from "@gopher/engine";

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Degrees clockwise from north, in [0, 360). */
export function bearingDegrees(from: GeoPoint, to: GeoPoint): number {
  const lat1 = radians(from.latitudeDeg);
  const lat2 = radians(to.latitudeDeg);
  const dLon = radians(to.longitudeDeg - from.longitudeDeg);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((((Math.atan2(y, x) * 180) / Math.PI) % 360) + 360) % 360;
}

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
