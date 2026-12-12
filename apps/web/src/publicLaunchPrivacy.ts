/** Select a stable, non-GPS point for the part of a shot shared with a multiplayer room. */
import { useSyncExternalStore } from "react";
import { surfaceDistanceMeters, type GeoPoint } from "@gopher/engine";
import { coordinateOrigin, resolveCoordinateOrigin } from "./launchOrigins";
import { tabStorage } from "./tabStorage";
import { placeById, type Place } from "./locations";
import { featuredOrigins } from "./featuredOrigins";

export type PublicLaunchPrivacy = "nearby" | "different-city";
export const maxMaskDistanceMeters = 20 * 1609.344;
const mile = 1609.344;
const minMaskDistanceMeters = 8 * mile;
const outerCellOffsetMeters = 12 * mile;
const stickyCellMeters = 6 * mile;
const preference = "gopher.public-launch-privacy";
const nearbyKey = "gopher.private-nearby-cell-v2:";
const rad = Math.PI / 180;

export function maskPublicMatchCode(code: string): string {
  return `PM-${code}`;
}

const handoffKey = "gopher.public-private-handoff:";
export function protectPublicHandoff(code: string): void {
  tabStorage.setItem(handoffKey + code, "yes");
}
export function maskedPublicRoom(code: string): boolean {
  return (
    /^(?:PM-[A-Z0-9][A-Z0-9-]*|PUBLIC-\d{1,2}-\d{1,2}(?:-[0-9A-F]{8})?)$/u.test(code) ||
    tabStorage.getItem(handoffKey + code) === "yes"
  );
}

let remembered: { cell: MaskCell; place: Place } | undefined;
let privacy: PublicLaunchPrivacy = "nearby";
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePublicLaunchPrivacy(): PublicLaunchPrivacy {
  return useSyncExternalStore(subscribe, launchPrivacy);
}

function read(key: string): string | null {
  try {
    return globalThis.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): boolean {
  try {
    globalThis.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function launchPrivacy(): PublicLaunchPrivacy {
  const saved = read(preference);
  return saved === "different-city" || saved === "nearby" ? saved : privacy;
}

export function setLaunchPrivacy(value: PublicLaunchPrivacy): void {
  privacy = value;
  write(preference, value);
  for (const listener of listeners) listener();
}

function uniform(): number {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return (bytes[0] ?? 0) / 2 ** 32;
}

/** Choose within a spherical annulus. A window near the center is excluded intentionally. */
export function nearbyLaunchPoint(origin: GeoPoint, bearing: number, radius: number): GeoPoint {
  const radians = Math.PI * 2 * bearing;
  const range = Math.sqrt(
    minMaskDistanceMeters ** 2 + radius * (outerCellOffsetMeters ** 2 - minMaskDistanceMeters ** 2),
  );
  const travel = range / 6_399_600;
  const lat = origin.latitudeDeg * rad;
  const lon = origin.longitudeDeg * rad;
  const nextLat = Math.asin(
    Math.sin(lat) * Math.cos(travel) + Math.cos(lat) * Math.sin(travel) * Math.cos(radians),
  );
  const nextLon =
    lon +
    Math.atan2(
      Math.sin(radians) * Math.sin(travel) * Math.cos(lat),
      Math.cos(travel) - Math.sin(lat) * Math.sin(nextLat),
    );
  return {
    latitudeDeg: nextLat / rad,
    longitudeDeg: ((((nextLon / rad + 180) % 360) + 360) % 360) - 180,
    heightMeters: 0,
  };
}

interface MaskCell {
  key: string;
  center: GeoPoint;
}

function cellFor(point: GeoPoint): MaskCell {
  // A 0.1° band and latitude-adjusted longitude span are each at most seven miles wide.
  const row = Math.max(0, Math.min(1799, Math.floor((point.latitudeDeg + 90) * 10)));
  const latitudeDeg = (row + 0.5) / 10 - 90;
  const closestEquator = Math.max(0, Math.abs(latitudeDeg) - 0.05);
  const count = Math.max(1, Math.ceil(3600 * Math.cos(closestEquator * rad)));
  const longitude = (((point.longitudeDeg + 180) % 360) + 360) % 360;
  const column = Math.min(count - 1, Math.floor((longitude / 360) * count));
  const longitudeDeg = ((column + 0.5) * 360) / count - 180;
  return {
    key: row.toString() + ":" + column.toString(),
    center: { latitudeDeg, longitudeDeg, heightMeters: 0 },
  };
}

function publicCellPlace(cell: MaskCell): Place | undefined {
  const key = nearbyKey + cell.key;
  const saved = resolveCoordinateOrigin(read(key) ?? "");
  if (saved) return saved;
  const place = coordinateOrigin("virtual", nearbyLaunchPoint(cell.center, uniform(), uniform()));
  if (place && write(key, place.id)) return place;
  // No storage: fall back to a coarse fixed cell center, not fresh samples around GPS.
  return coordinateOrigin("virtual", cell.center);
}

function near(origin: GeoPoint): Place | undefined {
  if (
    remembered &&
    surfaceDistanceMeters(origin, remembered.cell.center) <= stickyCellMeters &&
    surfaceDistanceMeters(origin, remembered.place.point) <= maxMaskDistanceMeters
  ) {
    return remembered.place;
  }
  const cell = cellFor(origin);
  const place = publicCellPlace(cell);
  if (place) remembered = { cell, place };
  return place;
}

/** The same public landmark for everyone, never chosen based on real GPS. */
function sanFrancisco(): Place | undefined {
  const landmark = placeById("sf");
  return landmark && { ...landmark, name: "San Francisco" };
}

export function publicLaunchOrigin(id: string, mode = launchPrivacy()): Place | undefined {
  const origin = resolveCoordinateOrigin(id);
  if (!origin) return undefined;
  if (mode === "different-city") return sanFrancisco();
  return near(origin.point);
}

/** Prevent a device location from getting into a public lobby's shared course settings. */
export function publicRoomCourseOrigin(code: string, id: string): string {
  if (!maskedPublicRoom(code) || !id.startsWith("geo:gps:")) return id;
  return publicLaunchOrigin(id)?.id ?? featuredOrigins()[0]?.id ?? "photo-times-square";
}
