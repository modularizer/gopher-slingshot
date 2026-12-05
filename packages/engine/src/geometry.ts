/** WGS84 geodetic/ECEF geometry shared by the deterministic shot engine. */

/** A geodetic point: latitude/longitude in degrees and ellipsoidal height in meters. */
export interface GeoPoint {
  latitudeDeg: number;
  longitudeDeg: number;
  heightMeters: number;
}

/** An Earth-centered, Earth-fixed vector in meters or meters per second. */
export type EcefVector = readonly [xMeters: number, yMeters: number, zMeters: number];

/** WGS84 semi-major axis (meters). */
export const WGS84_SEMI_MAJOR_AXIS_METERS = 6378137;
/** WGS84 semi-minor axis (meters). */
export const WGS84_SEMI_MINOR_AXIS_METERS = 6356752.314245179;
/** WGS84 inverse flattening. */
export const WGS84_INVERSE_FLATTENING = 298.257223563;
/** Earth's standard gravitational parameter (m^3/s^2). */
export const EARTH_MU_M3_PER_S2 = 3.986004418e14;
/** Alias used by the integrator for explicit WGS84 gravity. */
export const WGS84_MU_M3_PER_S2 = EARTH_MU_M3_PER_S2;

const A = WGS84_SEMI_MAJOR_AXIS_METERS;
const F = 1 / WGS84_INVERSE_FLATTENING;
const E2 = F * (2 - F);

const dot = (a: EcefVector, b: EcefVector): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a: EcefVector, b: EcefVector, scale = 1): EcefVector => [
  a[0] + b[0] * scale,
  a[1] + b[1] * scale,
  a[2] + b[2] * scale,
];
const subtract = (a: EcefVector, b: EcefVector): EcefVector => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const length = (a: EcefVector): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: EcefVector): EcefVector => {
  const magnitude = length(a);
  if (magnitude === 0) throw new RangeError("Zero vector");
  return [a[0] / magnitude, a[1] / magnitude, a[2] / magnitude];
};
const radians = (degrees: number): number => (degrees * Math.PI) / 180;
const degrees = (radiansValue: number): number => (radiansValue * 180) / Math.PI;

/** Normalize a compass heading to [0, 360). */
export function normalizeHeadingDegrees(headingDegrees: number): number {
  if (!Number.isFinite(headingDegrees)) throw new RangeError("Heading must be finite");
  return ((headingDegrees % 360) + 360) % 360;
}

/** Validate a finite geodetic point with latitude in [-90, 90]. */
export function validatePoint(point: GeoPoint): void {
  if (
    !Number.isFinite(point.latitudeDeg) ||
    Math.abs(point.latitudeDeg) > 90 ||
    !Number.isFinite(point.longitudeDeg) ||
    !Number.isFinite(point.heightMeters)
  )
    throw new RangeError("Invalid geodetic point");
}

/** Convert a geodetic point to WGS84 Earth-centered Earth-fixed meters. */
export function toEcef(point: GeoPoint): EcefVector {
  validatePoint(point);
  const lat = radians(point.latitudeDeg);
  const lon = radians(point.longitudeDeg);
  const n = A / Math.sqrt(1 - E2 * Math.sin(lat) ** 2);
  return [
    (n + point.heightMeters) * Math.cos(lat) * Math.cos(lon),
    (n + point.heightMeters) * Math.cos(lat) * Math.sin(lon),
    (n * (1 - E2) + point.heightMeters) * Math.sin(lat),
  ];
}

/** Convert WGS84 Earth-centered Earth-fixed meters back to geodetic coordinates. */
export function fromEcef(vector: EcefVector): GeoPoint {
  const lon = Math.atan2(vector[1], vector[0]);
  const p = Math.hypot(vector[0], vector[1]);
  const b = A * (1 - F);
  if (p < 1e-9 && Math.abs(vector[2]) < 1e-9)
    return { latitudeDeg: 0, longitudeDeg: 0, heightMeters: -b };
  const ep2 = (A * A - b * b) / (b * b);
  const theta = Math.atan2(vector[2] * A, p * b);
  const rawLat = Math.atan2(
    vector[2] + ep2 * b * Math.sin(theta) ** 3,
    p - E2 * A * Math.cos(theta) ** 3,
  );
  const lat = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, rawLat));
  const n = A / Math.sqrt(1 - E2 * Math.sin(lat) ** 2);
  const heightMeters =
    Math.abs(Math.cos(lat)) > 1e-10 ? p / Math.cos(lat) - n : Math.abs(vector[2]) - b;
  return { latitudeDeg: degrees(lat), longitudeDeg: degrees(lon), heightMeters };
}

/** Local east/north/up basis at a geodetic point. */
function basis(point: GeoPoint): { east: EcefVector; north: EcefVector; up: EcefVector } {
  const lat = radians(point.latitudeDeg);
  const lon = radians(point.longitudeDeg);
  return {
    east: [-Math.sin(lon), Math.cos(lon), 0],
    north: [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)],
    up: [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)],
  };
}

/** Geodetic up direction in ECEF (the ellipsoid normal). */
export function upEcef(point: GeoPoint): EcefVector {
  return basis(point).up;
}

/** Local east/north/up base vectors, exposed for aim and impact diagnostics. */
export function localBasis(point: GeoPoint): {
  east: EcefVector;
  north: EcefVector;
  up: EcefVector;
} {
  return basis(point);
}

/** Aim from origin to target in true-north clockwise azimuth and elevation above local horizon. */
export function aimAt(
  origin: GeoPoint,
  target: GeoPoint,
): { azimuthDeg: number; elevationDeg: number; distanceMeters: number } {
  const delta = subtract(toEcef(target), toEcef(origin));
  const axes = basis(origin);
  return {
    azimuthDeg: normalizeHeadingDegrees(
      degrees(Math.atan2(dot(delta, axes.east), dot(delta, axes.north))),
    ),
    elevationDeg: degrees(Math.asin(dot(unit(delta), axes.up))),
    distanceMeters: length(delta),
  };
}

/** Unit direction from a geodetic origin for an azimuth/elevation pair. */
export function launchDirection(
  origin: GeoPoint,
  azimuthDeg: number,
  elevationDeg: number,
): EcefVector {
  if (!Number.isFinite(azimuthDeg) || !Number.isFinite(elevationDeg))
    throw new RangeError("Invalid launch direction");
  if (Math.abs(elevationDeg) > 90) throw new RangeError("Invalid launch elevation");
  const axes = basis(origin);
  const az = radians(azimuthDeg);
  const el = radians(elevationDeg);
  return add(
    add(
      [
        axes.north[0] * Math.cos(el) * Math.cos(az),
        axes.north[1] * Math.cos(el) * Math.cos(az),
        axes.north[2] * Math.cos(el) * Math.cos(az),
      ],
      [
        axes.east[0] * Math.cos(el) * Math.sin(az),
        axes.east[1] * Math.cos(el) * Math.sin(az),
        axes.east[2] * Math.cos(el) * Math.sin(az),
      ],
    ),
    [axes.up[0] * Math.sin(el), axes.up[1] * Math.sin(el), axes.up[2] * Math.sin(el)],
  );
}

/** Add two ECEF vectors, optionally scaling the second. */
export function addEcef(a: EcefVector, b: EcefVector, scale = 1): EcefVector {
  return add(a, b, scale);
}

/** Subtract ECEF vectors. */
export function subtractEcef(a: EcefVector, b: EcefVector): EcefVector {
  return subtract(a, b);
}

/** Euclidean length of an ECEF vector. */
export function ecefLength(vector: EcefVector): number {
  return length(vector);
}

/** Dot product of ECEF vectors. */
export function ecefDot(a: EcefVector, b: EcefVector): number {
  return dot(a, b);
}

/** Scale an ECEF vector. */
export function scaleEcef(vector: EcefVector, scale: number): EcefVector {
  return [vector[0] * scale, vector[1] * scale, vector[2] * scale];
}
