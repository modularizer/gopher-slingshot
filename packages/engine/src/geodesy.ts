/** Robust WGS84 inverse geodesic distance with an explicit near-antipodal fallback. */
import {
  WGS84_INVERSE_FLATTENING,
  WGS84_SEMI_MAJOR_AXIS_METERS,
  WGS84_SEMI_MINOR_AXIS_METERS,
  validatePoint,
} from "./geometry";
import type { GeoPoint } from "./geometry";

const A = WGS84_SEMI_MAJOR_AXIS_METERS;
const B = WGS84_SEMI_MINOR_AXIS_METERS;
const F = 1 / WGS84_INVERSE_FLATTENING;
const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Vincenty inverse distance on the WGS84 ellipsoid, with a spherical near-antipodal fallback. */
export function surfaceDistanceMeters(a: GeoPoint, b: GeoPoint): number {
  validatePoint(a);
  validatePoint(b);
  const L = radians(b.longitudeDeg - a.longitudeDeg);
  const u1 = Math.atan((1 - F) * Math.tan(radians(a.latitudeDeg)));
  const u2 = Math.atan((1 - F) * Math.tan(radians(b.latitudeDeg)));
  const sinU1 = Math.sin(u1);
  const cosU1 = Math.cos(u1);
  const sinU2 = Math.sin(u2);
  const cosU2 = Math.cos(u2);
  let lambda = L;
  for (let iteration = 0; iteration < 150; iteration++) {
    const sin = Math.sin(lambda);
    const cos = Math.cos(lambda);
    const sinSigma = Math.hypot(cosU2 * sin, cosU1 * sinU2 - sinU1 * cosU2 * cos);
    if (sinSigma === 0) return 0;
    const cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cos;
    const sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = (cosU1 * cosU2 * sin) / sinSigma;
    const cosSqAlpha = 1 - sinAlpha * sinAlpha;
    const cos2SigmaM = cosSqAlpha ? cosSigma - (2 * sinU1 * sinU2) / cosSqAlpha : 0;
    const C = (F / 16) * cosSqAlpha * (4 + F * (4 - 3 * cosSqAlpha));
    const previous = lambda;
    lambda =
      L +
      (1 - C) *
        F *
        sinAlpha *
        (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM ** 2)));
    if (Math.abs(lambda - previous) < 1e-12) {
      const uSq = (cosSqAlpha * (A * A - B * B)) / (B * B);
      const coefficientA = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
      const coefficientB = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
      const deltaSigma =
        coefficientB *
        sinSigma *
        (cos2SigmaM +
          (coefficientB / 4) *
            (cosSigma * (-1 + 2 * cos2SigmaM ** 2) -
              (coefficientB / 6) *
                cos2SigmaM *
                (-3 + 4 * sinSigma ** 2) *
                (-3 + 4 * cos2SigmaM ** 2)));
      return B * coefficientA * (sigma - deltaSigma);
    }
  }
  // Vincenty does not converge for some near-antipodal pairs; this fallback is approximate.
  const lat1 = radians(a.latitudeDeg);
  const lat2 = radians(b.latitudeDeg);
  const central =
    2 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(L / 2) ** 2,
        ),
      ),
    );
  return 6371008.8 * central;
}
