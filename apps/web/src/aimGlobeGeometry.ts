/** Spherical display geometry for the player-controlled aiming globe. */
import type { GeoPoint } from "@gopher/engine";
import { Vector3 } from "three";

const radians = Math.PI / 180;
const meanEarthRadiusMiles = 3958.76;

export function aimGlobePoint(point: GeoPoint): Vector3 {
  const longitude = point.longitudeDeg * radians;
  const latitude = point.latitudeDeg * radians;
  return new Vector3(
    Math.cos(latitude) * Math.cos(longitude),
    Math.sin(latitude),
    -Math.cos(latitude) * Math.sin(longitude),
  );
}

export function aimGlobeArc(origin: GeoPoint, target: GeoPoint) {
  const start = aimGlobePoint(origin);
  const end = aimGlobePoint(target);
  const angle = start.angleTo(end);
  const miles = angle * meanEarthRadiusMiles;
  if (angle < 1e-7) return { start, end, miles, samples: [] };
  const normal = new Vector3().crossVectors(start, end);
  if (normal.lengthSq() < 1e-20) {
    // There is no single shortest path to an exact antipode. Pick a stable plane.
    normal.crossVectors(
      start,
      Math.abs(start.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0),
    );
  }
  normal.normalize();
  const count = Math.max(2, Math.ceil(angle / 0.037));
  const samples = Array.from({ length: count - 1 }, (_, i) =>
    start.clone().applyAxisAngle(normal, (angle * (i + 1)) / count),
  );
  return { start, end, miles, samples };
}
