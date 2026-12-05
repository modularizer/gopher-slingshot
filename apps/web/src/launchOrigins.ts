/** Curated, measured, and virtual launch origins share a canonical on-wire identifier. */
import type { GeoPoint } from "@gopher/engine";
import { featuredOrigin, featuredOrigins } from "./featuredOrigins";
import {
  customOriginSetPrefix,
  customPlaceIds,
  customPlacePrefix,
  resolveCustomPlace,
} from "./customPlaces";
import { placeById, type Place } from "./locations";
import { hashSeed, seededRandom } from "./seededRandom";

export type CoordinateSource = "gps" | "virtual";
const coordinateId =
  /^geo:(gps|virtual):(-?\d{1,3}(?:\.\d{1,5})?):(-?\d{1,3}(?:\.\d{1,5})?):(-?\d{1,5}(?:\.\d)?)$/;

export function coordinateOrigin(source: CoordinateSource, point: GeoPoint): Place | undefined {
  const { latitudeDeg, longitudeDeg, heightMeters } = point;
  if (!Number.isFinite(latitudeDeg) || Math.abs(latitudeDeg) > 90) return undefined;
  if (!Number.isFinite(longitudeDeg) || Math.abs(longitudeDeg) > 180) return undefined;
  if (!Number.isFinite(heightMeters) || heightMeters < -500 || heightMeters > 10000)
    return undefined;
  const lat = Number(latitudeDeg.toFixed(5));
  const lon = Number(longitudeDeg.toFixed(5));
  const h = Number(heightMeters.toFixed(1));
  return {
    id: `geo:${source}:${lat.toFixed(5)}:${lon.toFixed(5)}:${h.toFixed(1)}`,
    name: source === "gps" ? "Current location" : "Virtual coordinates",
    point: { latitudeDeg: lat, longitudeDeg: lon, heightMeters: h },
  };
}

export function resolveCoordinateOrigin(value: string): Place | undefined {
  const match = coordinateId.exec(value);
  if (!match) return undefined;
  const source = match[1] === "gps" ? "gps" : "virtual";
  const origin = coordinateOrigin(source, {
    latitudeDeg: Number(match[2]),
    longitudeDeg: Number(match[3]),
    heightMeters: Number(match[4]),
  });
  return origin?.id === value ? origin : undefined;
}

/** A custom origin set (`cs:<blob>`) stands for its first place wherever one origin is needed. */
function resolveCustomOrigin(id: string): Place | undefined {
  if (id.startsWith(customPlacePrefix)) return resolveCustomPlace(id);
  if (!id.startsWith(customOriginSetPrefix) || id.length > maxCustomSetId) return undefined;
  const first = customPlaceIds(id.slice(customOriginSetPrefix.length))[0];
  return first === undefined ? undefined : resolveCustomPlace(first);
}

export function resolveOrigin(id: string): Place | undefined {
  return (
    placeById(id) ?? featuredOrigin(id) ?? resolveCoordinateOrigin(id) ?? resolveCustomOrigin(id)
  );
}

/** Longest id of a custom origin set: up to ten places in a URL segment. */
export const maxCustomSetId = 4100;

export function validOriginId(id: unknown): id is string {
  const limit = typeof id === "string" && id.startsWith("c") ? maxCustomSetId : 64;
  return typeof id === "string" && id.length <= limit && resolveOrigin(id) !== undefined;
}

export function allowedRoomOrigin(originId: string, modeIds: readonly string[]): boolean {
  return (
    modeIds.includes(originId) ||
    Boolean(featuredOrigin(originId)) ||
    resolveCoordinateOrigin(originId) !== undefined ||
    resolveCustomOrigin(originId) !== undefined
  );
}

export function shotOriginId(
  shared: string,
  personal: string | undefined,
  usePersonal: boolean,
): string {
  if (!usePersonal || !personal || !validOriginId(personal)) return shared;
  return personal;
}

/** True when a target sits so close to the launch origin that the shot would be trivial. */
export function sharesOrigin(originId: string, place: Place): boolean {
  if (place.id === originId) return true;
  const origin = resolveOrigin(originId);
  if (!origin) return false;
  const rad = Math.PI / 180;
  const a = origin.point;
  const b = place.point;
  const dLat = (b.latitudeDeg - a.latitudeDeg) * rad;
  const dLon = (b.longitudeDeg - a.longitudeDeg) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitudeDeg * rad) * Math.cos(b.latitudeDeg * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h)) < 20;
}

/**
 * One launch origin per round: the first as chosen, every later round a different place from the
 * same pool the targets come from (the featured photo spots when no pool is given), never one on
 * top of that round's target. Deterministic for a given seed.
 */
export function roundOriginIds(
  first: string,
  targetIds: readonly string[],
  seed: number,
  pool: readonly string[] = featuredOrigins().map(({ id }) => id),
): string[] {
  if (first.startsWith(customOriginSetPrefix)) return customRoundOrigins(first, targetIds);
  const next = seededRandom(hashSeed("round-origins:" + (seed >>> 0).toString()));
  const ids = [first];
  for (let round = 1; round < targetIds.length; round += 1) {
    const previous = ids[round - 1] ?? first;
    const target = resolveOrigin(targetIds[round] ?? "");
    const options = pool.filter((id) => id !== previous && !(target && sharesOrigin(id, target)));
    ids.push(options[Math.floor(next() * options.length)] ?? previous);
  }
  return ids;
}

/** A custom set's places in the order given, skipping any that sit on top of that round's target. */
function customRoundOrigins(set: string, targetIds: readonly string[]): string[] {
  const pool = customPlaceIds(set.slice(customOriginSetPrefix.length));
  return targetIds.map((targetId, round) => {
    const target = resolveOrigin(targetId);
    const usable = pool.filter((id) => !(target && sharesOrigin(id, target)));
    return usable[round % Math.max(1, usable.length)] ?? pool[0] ?? set;
  });
}
