/**
 * Custom origins and destinations carried in the address. A list of places is JSON, UTF-8, then
 * base64url, and fills one URL segment: `[{name, city, state, country, lat, lng}, …]`. Each place
 * also gets a self-describing id (`cp:<base64url>`), so every peer resolves it identically with
 * no registry, the same way coordinate origins already work. Everything decoded is untrusted:
 * counts, lengths and coordinate ranges are checked before a place exists.
 */
import type { Place } from "./locations";

export interface CustomPlace {
  name: string;
  city?: string;
  state?: string;
  country?: string;
  lat: number;
  lng: number;
}

/** Id prefixes: one custom place, a custom origin set, and a custom destination collection. */
export const customPlacePrefix = "cp:";
export const customOriginSetPrefix = "cs:";
export const customDestinationPrefix = "cu:";

export const maxCustomPlaces = 10;
const maxName = 60;
const maxDetail = 40;

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(blob: string): string | undefined {
  if (!/^[A-Za-z0-9_-]*$/.test(blob)) return undefined;
  try {
    const binary = atob(blob.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder("utf-8", { fatal: true }).decode(
      Uint8Array.from(binary, (char) => char.charCodeAt(0)),
    );
  } catch {
    return undefined;
  }
}

const text = (value: unknown, max: number, min: number): string | undefined =>
  typeof value === "string" && value.length >= min && value.length <= max ? value : undefined;
/** Absent optional text reads as empty; present but invalid reads as undefined. */
const detail = (value: unknown): string | undefined =>
  value === undefined || value === "" ? "" : text(value, maxDetail, 0);
const coordinate = (value: unknown, limit: number): number | undefined =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit
    ? Number(value.toFixed(5))
    : undefined;

function buildPlace(
  name: string | undefined,
  city: string | undefined,
  state: string | undefined,
  country: string | undefined,
  lat: number | undefined,
  lng: number | undefined,
): CustomPlace | undefined {
  if (name === undefined || city === undefined || state === undefined) return undefined;
  if (country === undefined || lat === undefined || lng === undefined) return undefined;
  return {
    name,
    ...(city && { city }),
    ...(state && { state }),
    ...(country && { country }),
    lat,
    lng,
  };
}

/** One decoded entry, or undefined when any field is missing, mistyped, too long or out of range. */
function validPlace(value: unknown): CustomPlace | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const read = (key: string): unknown => Reflect.get(value, key);
  return buildPlace(
    text(read("name"), maxName, 1),
    detail(read("city")),
    detail(read("state")),
    detail(read("country")),
    coordinate(read("lat"), 90),
    coordinate(read("lng"), 180),
  );
}

/** The URL segment for a list of places. */
export function encodeCustomPlaces(list: readonly CustomPlace[]): string {
  return toBase64Url(JSON.stringify(list));
}

/** The places in a URL segment, or undefined if it is not a valid list of 1–10 places. */
export function decodeCustomPlaces(blob: string): CustomPlace[] | undefined {
  if (blob.length === 0 || blob.length > 4000) return undefined;
  const text = fromBase64Url(blob);
  if (text === undefined) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > maxCustomPlaces) {
    return undefined;
  }
  const places = parsed.map(validPlace);
  return places.every((place) => place !== undefined) ? places : undefined;
}

/** The id that stands for one custom place everywhere a place id travels. */
export function customPlaceId(place: CustomPlace): string {
  const { name, city = "", state = "", country = "", lat, lng } = place;
  return customPlacePrefix + toBase64Url(JSON.stringify([name, city, state, country, lat, lng]));
}

/** JSON text as a list of unknown values, or undefined if it is not an array. */
function jsonList(text: string): unknown[] | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    return Array.isArray(parsed) ? parsed.map((item: unknown) => item) : undefined;
  } catch {
    return undefined;
  }
}

/** A place from the six stored fields `[name, city, state, country, lat, lng]`. */
function placeFromFields(id: string, fields: unknown[]): Place | undefined {
  const [name, city, state, country, lat, lng] = fields;
  const place = validPlace({ name, city, state, country, lat, lng });
  if (!place) return undefined;
  const locale = [place.city, place.state, place.country].filter(Boolean).join(", ");
  return {
    id,
    name: place.name,
    ...(locale && { locale }),
    point: { latitudeDeg: place.lat, longitudeDeg: place.lng, heightMeters: 0 },
  };
}

/** The place behind a `cp:` id, or undefined. */
export function resolveCustomPlace(id: string): Place | undefined {
  if (!id.startsWith(customPlacePrefix) || id.length > 400) return undefined;
  const text = fromBase64Url(id.slice(customPlacePrefix.length));
  const fields = text === undefined ? undefined : jsonList(text);
  return fields?.length === 6 ? placeFromFields(id, fields) : undefined;
}

/** The place ids of a custom list; empty when the blob is not valid. */
export function customPlaceIds(blob: string): string[] {
  return (decodeCustomPlaces(blob) ?? []).map(customPlaceId);
}
