/**
 * Panorama-to-world alignment. World convention: north is -Z, east is +X, so
 * heading h (degrees clockwise from north) points along (sin h, 0, -cos h).
 * Three's equirect mapping puts u=0.25 on -Z and u grows north → east → south,
 * i.e. u increases with compass heading. Rotating a panorama about +Y by
 * (northU - 0.25) * 2π therefore places the image column `northU` on north.
 */
export interface PanoramaOrientation {
  /** Image column (0–1) that shows true north; curated, verified by hand. */
  northU?: number;
  /** Compass heading in degrees of the image's centre column (u = 0.5), from provider metadata. */
  centerHeading?: number;
}

/** Column showing true north when the centre column faces `heading` degrees. */
export function northUFromCenterHeading(heading: number): number {
  const u = (0.5 - heading / 360) % 1;
  return u < 0 ? u + 1 : u;
}

/** North column for a photo, or undefined when its orientation is unknown. */
export function photoNorthU(photo: PanoramaOrientation): number | undefined {
  if (typeof photo.northU === "number" && Number.isFinite(photo.northU)) return photo.northU;
  if (typeof photo.centerHeading === "number" && Number.isFinite(photo.centerHeading))
    return northUFromCenterHeading(photo.centerHeading);
  return undefined;
}

/** Y rotation (radians) for a background or sphere so that `northU` faces -Z. */
export function rotationForNorthU(northU: number): number {
  return (northU - 0.25) * Math.PI * 2;
}
