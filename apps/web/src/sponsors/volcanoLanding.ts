/** Presentation-only geography gate. It never moves a shot or any player location. */

type GeographicPoint = Readonly<{ latitude: number; longitude: number }>;

const volcanicRegions = [
  ["Kīlauea", "332010", 19.421, -155.287, 30],
  ["Mount St. Helens", "321050", 46.2, -122.18, 45],
  ["Fuji", "283030", 35.361, 138.728, 35],
  ["Merapi", "263250", -7.54, 110.446, 32],
  ["Villarrica", "357120", -39.42, -71.93, 40],
  ["Ruapehu", "241100", -39.28, 175.57, 42],
  ["Popocatépetl", "341090", 19.023, -98.622, 35],
  ["Etna", "211060", 37.748, 14.999, 38],
] as const;

export const VOLCANO_ELIGIBLE_CHANCE = 0.125;
const rad = Math.PI / 180;

function distanceKm(a: GeographicPoint, latitude: number, longitude: number): number {
  const h =
    Math.sin((latitude - a.latitude) * rad * 0.5) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(latitude * rad) *
      Math.sin((longitude - a.longitude) * rad * 0.5) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** The radius is a conservative game art choice, not a hazard or exclusion zone. */
export function findVolcanicRegion(endpoint: GeographicPoint) {
  if (
    !Number.isFinite(endpoint.latitude) ||
    !Number.isFinite(endpoint.longitude) ||
    Math.abs(endpoint.latitude) > 90 ||
    Math.abs(endpoint.longitude) > 180
  )
    return;
  let best: { volcano: string; source: string; distanceKm: number } | undefined;
  for (const [volcano, id, lat, lon, radius] of volcanicRegions) {
    const km = distanceKm(endpoint, lat, lon);
    if (km > radius || (best && best.distanceKm <= km)) continue;
    best = { volcano, source: `https://volcano.si.edu/volcano.cfm?vn=${id}`, distanceKm: km };
  }
  return best;
}

function unitHash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Same public shot seed and endpoint produce the same art. Unknown/water terrain
 * and underground spurts are ineligible. Scene coordinates represent a fictional
 * crater in the region, not the recorded landing point or a real current eruption.
 */
export function selectVolcanoLanding(input: {
  endpoint: GeographicPoint;
  seed: string;
  surface: "land" | "water" | "unknown";
  travel: "flight" | "dig";
}) {
  if (input.surface !== "land" || input.travel !== "flight" || !input.seed) return;
  const region = findVolcanicRegion(input.endpoint);
  if (!region || unitHash(`volcano-v1:${input.seed}`) >= VOLCANO_ELIGIBLE_CHANCE) return;
  return region;
}
