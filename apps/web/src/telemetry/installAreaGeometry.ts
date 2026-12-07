/** Match a reading against generalized Census county polygons in the lookup worker. */
export type County = [
  code: string,
  west: number,
  south: number,
  east: number,
  north: number,
  rings: number[][],
];
const units = 10_000;
const metersPerDegree = 111_200;
const boundaryMargin = 200;
export const maxUncertaintyMeters = 50_000;

function onRing(
  ring: readonly number[],
  latitude: number,
  longitude: number,
  metersPerLon: number,
  radiusSquared: number,
): { inside: boolean; near: boolean } {
  let x0 = 0,
    y0 = 0,
    inside = false,
    near = false;
  for (let i = 0; i < ring.length; i += 2) {
    const x = x0 + (ring[i] ?? 0);
    const y = y0 + (ring[i + 1] ?? 0);
    if (i > 0) {
      if (y > latitude !== y0 > latitude && longitude < x + ((x0 - x) * (latitude - y)) / (y0 - y))
        inside = !inside;
      if (!near) {
        const px = (x0 - longitude) * metersPerLon;
        const py = (y0 - latitude) * (metersPerDegree / units);
        const dx = (x - x0) * metersPerLon;
        const dy = (y - y0) * (metersPerDegree / units);
        const projection = Math.max(
          0,
          Math.min(1, -(px * dx + py * dy) / (dx * dx + dy * dy || 1)),
        );
        near = (px + projection * dx) ** 2 + (py + projection * dy) ** 2 <= radiusSquared;
      }
    }
    x0 = x;
    y0 = y;
  }
  return { inside, near };
}

export function validReading(latitude: number, longitude: number, accuracy: number): boolean {
  return (
    [latitude, longitude, accuracy].every(Number.isFinite) &&
    accuracy > 0 &&
    accuracy <= maxUncertaintyMeters &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  );
}

interface Reading {
  lat: number;
  lon: number;
  metresLon: number;
  pad: number;
  verticalPad: number;
  radiusSquared: number;
}

function testPolygon(rings: number[][], point: Reading, longitude: number) {
  let inside = false;
  let nearby = false;
  for (const ring of rings) {
    const state = onRing(ring, point.lat, longitude, point.metresLon, point.radiusSquared);
    if (state.inside) inside = !inside;
    nearby ||= state.near;
  }
  return { inside, nearby };
}

function countyMatch([, west, south, east, north, rings]: County, point: Reading) {
  const { lat, lon, pad, verticalPad } = point;
  if (lat + verticalPad < south || lat - verticalPad > north) return;
  for (const candidate of [lon, lon - 360 * units, lon + 360 * units]) {
    if (candidate + pad < west || candidate - pad > east) continue;
    const { inside, nearby } = testPolygon(rings, point, candidate);
    if (inside || nearby) return { interior: inside && !nearby };
  }
  return undefined;
}

/** Return a five-digit county GEOID or state FIPS when only the state can be resolved. */
export function findInstallArea(
  rows: readonly County[],
  latitude: number,
  longitude: number,
  accuracy: number,
): string | undefined {
  if (!validReading(latitude, longitude, accuracy)) return;
  const uncertainty = accuracy + boundaryMargin;
  const metresLon = Math.max(1, metersPerDegree * Math.cos((latitude * Math.PI) / 180)) / units;
  const point = {
    lat: latitude * units,
    lon: longitude * units,
    metresLon,
    pad: uncertainty / metresLon,
    verticalPad: (uncertainty * units) / metersPerDegree,
    radiusSquared: uncertainty ** 2,
  };
  const possible = new Set<string>();
  let interior: string | undefined;
  for (const row of rows) {
    const match = countyMatch(row, point);
    if (!match) continue;
    const [id] = row;
    if (match.interior) interior = id;
    possible.add(id);
  }
  if (interior && possible.size === 1) return interior;
  if (possible.size >= 2) {
    const states = new Set([...possible].map((county) => county.slice(0, 2)));
    if (states.size === 1) return states.values().next().value;
  }
  // No guessed county/state for border and offshore fixes.
  return undefined;
}
