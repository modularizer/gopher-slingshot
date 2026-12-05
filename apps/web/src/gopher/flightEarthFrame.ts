/** Align the geographic sphere with the point and heading under the current flight sample. */
import { Matrix4, type Quaternion, Vector3 } from "three";
import type { EngineFlightTrack, FlightSurface } from "./engineFlightTrack";
import { cinematicContactSeconds } from "./cinematicFlight";

const radians = Math.PI / 180;
const angularDelta = (from: number, to: number): number =>
  ((((to - from + 180) % 360) + 360) % 360) - 180;

/** Sample the real route in playback time, crossing the antimeridian by the short arc. */
export function flightSurface(
  track: EngineFlightTrack,
  seconds: number,
): FlightSurface | undefined {
  const samples = track.points;
  if (samples.length < 2) return undefined;
  const time = Math.max(0, Math.min(1, seconds / cinematicContactSeconds)) * track.durationSeconds;
  let low = 0;
  let high = samples.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >>> 1;
    if ((samples[mid]?.seconds ?? Infinity) <= time) low = mid;
    else high = mid;
  }
  const a = samples[low];
  const b = samples[high];
  if (!a?.surface || !b?.surface) return undefined;
  const t = Math.max(0, Math.min(1, (time - a.seconds) / Math.max(1e-6, b.seconds - a.seconds)));
  return {
    latitudeDeg: a.surface.latitudeDeg + t * (b.surface.latitudeDeg - a.surface.latitudeDeg),
    longitudeDeg:
      a.surface.longitudeDeg + t * angularDelta(a.surface.longitudeDeg, b.surface.longitudeDeg),
    azimuthDeg: a.surface.azimuthDeg + t * angularDelta(a.surface.azimuthDeg, b.surface.azimuthDeg),
  };
}

/** Map geographic up to scene up, and the true bearing to the film's forward (-Z). */
export function earthOrientation() {
  const up = new Vector3();
  const north = new Vector3();
  const east = new Vector3();
  const forward = new Vector3();
  const right = new Vector3();
  const basis = new Matrix4();
  return ({ latitudeDeg, longitudeDeg, azimuthDeg }: FlightSurface, rotation: Quaternion): void => {
    const lat = latitudeDeg * radians;
    const lon = longitudeDeg * radians;
    const az = azimuthDeg * radians;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);
    const cosLon = Math.cos(lon);
    const sinLon = Math.sin(lon);
    up.set(cosLat * cosLon, sinLat, -cosLat * sinLon);
    north.set(-sinLat * cosLon, cosLat, sinLat * sinLon);
    east.set(-sinLon, 0, -cosLon);
    forward.copy(north).multiplyScalar(Math.cos(az)).addScaledVector(east, Math.sin(az));
    right.crossVectors(forward, up);
    rotation.setFromRotationMatrix(basis.makeBasis(right, up, forward.negate())).invert();
  };
}
