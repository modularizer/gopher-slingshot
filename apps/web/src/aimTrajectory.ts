/** Instant aiming cues: opening beam and approximate map direction, without simulating a shot. */
import type { GeoPoint } from "@gopher/engine";

export interface AimTrajectory {
  elevation: number;
  lengthMeters: number;
}

/** Draw only the first metres; long shots must not look like they land next to the launcher. */
export const previewMeters = 18;
/** A tunnel ignores the pull distance; a short guide keeps the underground direction in view. */
const tunnelPreviewMeters = 3;
/** The fire solver starts its automatic pitch search here. */
const automaticPitch = 38;
const radians = Math.PI / 180;
const earthRadiusMeters = 6_371_000;

export function aimDirection(
  distance: number,
  elevation: number,
  automatic: boolean,
): AimTrajectory | undefined {
  if (elevation < 0) return { elevation, lengthMeters: tunnelPreviewMeters };
  if (distance <= 0) return undefined;
  const pitch = automatic ? automaticPitch : elevation;
  const lengthMeters = Math.min(
    previewMeters,
    distance / Math.max(0.05, Math.cos(pitch * radians)),
  );
  return { elevation: pitch, lengthMeters };
}

/** Great-circle endpoint for the map compass, not the terrain-aware landing of the actual shot. */
export function approximateAimEndpoint(
  origin: GeoPoint,
  heading: number,
  meters: number,
): GeoPoint {
  const latitude = origin.latitudeDeg * radians;
  const bearing = heading * radians;
  const angularDistance = meters / earthRadiusMeters;
  const sinTarget =
    Math.sin(latitude) * Math.cos(angularDistance) +
    Math.cos(latitude) * Math.sin(angularDistance) * Math.cos(bearing);
  const targetLatitude = Math.asin(Math.max(-1, Math.min(1, sinTarget)));
  const longitudeOffset = Math.atan2(
    Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(latitude),
    Math.cos(angularDistance) - Math.sin(latitude) * Math.sin(targetLatitude),
  );
  return {
    latitudeDeg: targetLatitude / radians,
    longitudeDeg: origin.longitudeDeg + longitudeOffset / radians,
    heightMeters: 0,
  };
}
