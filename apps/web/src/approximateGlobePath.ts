/** The public arc is illustrative. Its endpoints are the stand-in and the actual landing. */
import { surfaceDistanceMeters, type GeoPoint, type TrajectorySample } from "@gopher/engine";

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function unit(point: GeoPoint): readonly [number, number, number] {
  const longitude = radians(point.longitudeDeg);
  const latitude = radians(point.latitudeDeg);
  return [
    Math.cos(latitude) * Math.cos(longitude),
    Math.cos(latitude) * Math.sin(longitude),
    Math.sin(latitude),
  ];
}

export function approximateGlobePath(from: GeoPoint, to: GeoPoint): TrajectorySample[] {
  const u = unit(from);
  const v = unit(to);
  const angle = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2])));
  const scale = Math.sin(angle);
  if (Math.abs(scale) < 1e-8) return [];
  const altitude = Math.min(700_000, surfaceDistanceMeters(from, to) / 12);
  return Array.from({ length: 33 }, (_, index) => {
    const t = index / 32;
    const a = Math.sin((1 - t) * angle) / scale;
    const b = Math.sin(t * angle) / scale;
    const x = a * u[0] + b * v[0];
    const y = a * u[1] + b * v[1];
    const z = a * u[2] + b * v[2];
    const middle = {
      longitudeDeg: (Math.atan2(y, x) * 180) / Math.PI,
      latitudeDeg: (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI,
      heightMeters: Math.sin(Math.PI * t) * altitude,
    };
    return {
      timeSeconds: t,
      position: index === 0 ? from : index === 32 ? to : middle,
      velocityEcefMps: [0, 0, 0],
    };
  });
}
