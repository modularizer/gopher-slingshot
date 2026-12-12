/** Tab-local Mapillary opt-in and lazy access to licensed offline panoramas. */
import { offlineOnly, subscribeOfflinePlay } from "./offlinePlay";
import { useSyncExternalStore } from "react";
import type { GeoPoint } from "@gopher/engine";
import { featuredOrigin } from "./featuredOrigins";
import { coordinateOrigin } from "./launchOrigins";
import { photoNorthU } from "./panoramaNorth";

export interface PhotoPoint {
  latitude: number;
  longitude: number;
}
export interface ScenePhoto extends PhotoPoint {
  id: string;
  label: string;
  src?: string;
  blob?: Blob;
  attribution: string;
  sourceUrl: string;
  licenseUrl: string;
  northU?: number;
  centerHeading?: number;
  captureHeight?: number;
}
interface PhotoApi {
  separation(a: PhotoPoint, b: PhotoPoint): number;
  nearestPhoto(
    photos: readonly ScenePhoto[],
    point: PhotoPoint,
    radius?: number,
  ): ScenePhoto | null;
  readFeatured(): Promise<ScenePhoto[]>;
  readFavorites(): Promise<ScenePhoto[]>;
  saveFavorite(photo: ScenePhoto): Promise<boolean>;
  removeFavorite(id: string): Promise<boolean>;
  photoBytes(photo: ScenePhoto, signal?: AbortSignal): Promise<Blob>;
  findMapillaryPhoto(
    point: PhotoPoint,
    token: string,
    signal?: AbortSignal,
    radius?: number,
  ): Promise<ScenePhoto | null>;
}
let api: Promise<PhotoApi> | undefined;
export function panoramaApi(): Promise<PhotoApi> {
  const path: string = import.meta.env.BASE_URL + "mapillary-scenes/provider.mjs";
  const url = new URL(path, location.href).href;
  api ??= import(/* @vite-ignore */ url) as Promise<PhotoApi>;
  return api;
}
/** Public client token (safe in browser code), injected at build time. */
const defaultToken = (import.meta.env.VITE_MAPILLARY_TOKEN ?? "").trim();
let token = defaultToken;
let state = { enabled: !offlineOnly() && Boolean(token), generation: 0 };
const listeners = new Set<() => void>();
const recent = new Map<string, Promise<ScenePhoto | null>>();
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function snapshot() {
  return state;
}
export function useMapillaryAccess() {
  return useSyncExternalStore(subscribe, snapshot);
}
function changed(): void {
  recent.clear();
  nearby = undefined;
  state = { enabled: !offlineOnly() && Boolean(token), generation: state.generation + 1 };
  listeners.forEach((listener) => {
    listener();
  });
}
subscribeOfflinePlay(changed);

/** Turn live lookup off, or back on with the bundled default token. */
export function setMapillaryLive(on: boolean): void {
  token = on ? defaultToken : "";
  changed();
}
export const hasDefaultMapillaryToken = defaultToken !== "";
export function photoFavoritesChanged(): void {
  changed();
}
export function photoPoint(point: GeoPoint): PhotoPoint {
  return { latitude: point.latitudeDeg, longitude: point.longitudeDeg };
}
export async function lookupMapillary(point: PhotoPoint, signal?: AbortSignal, radius = 50) {
  if (!token || offlineOnly())
    throw new Error("Mapillary lookup is off or no token was bundled in this build.");
  const api = await panoramaApi();
  if (offlineOnly()) return null;
  return api.findMapillaryPhoto(point, token, signal, radius);
}
async function findGamePhoto(
  point: PhotoPoint,
  compareLive: boolean,
  radius: number,
): Promise<ScenePhoto | null> {
  const service = await panoramaApi();
  const [featured, saved] = await Promise.all([
    service.readFeatured(),
    service.readFavorites().catch(() => []),
  ]);
  const known = [...featured, ...saved];
  const candidates = compareLive
    ? known.filter((photo) => photoNorthU(photo) !== undefined)
    : known;
  const local = service.nearestPhoto(candidates, point, radius);
  if (
    offlineOnly() ||
    !token ||
    (local && (!compareLive || service.separation(local, point) < 0.5))
  )
    return local;
  const live = await lookupMapillary(point, AbortSignal.timeout(6400), radius).catch(() => null);
  return service.nearestPhoto([...(local ? [local] : []), ...(live ? [live] : [])], point, radius);
}
export function gamePhoto(
  point: PhotoPoint,
  compareLive = false,
  radius = 50,
): Promise<ScenePhoto | null> {
  const key = [compareLive, radius, point.latitude.toFixed(5), point.longitude.toFixed(5)].join(
    ",",
  );
  const cached = recent.get(key);
  if (cached) return cached;
  const request = findGamePhoto(point, compareLive, radius).catch(() => null);
  recent.set(key, request);
  if (recent.size > 6) {
    const eldest = recent.keys().next().value;
    if (eldest !== undefined) recent.delete(eldest);
  }
  return request;
}

let nearby: { keys: string[]; value: Promise<ScenePhoto | null> } | undefined;

function photoKey(point: PhotoPoint): string {
  return point.latitude.toFixed(5) + "," + point.longitude.toFixed(5);
}

/** One tab-local fallback, keyed to the accepted fix and the same fix's shared rounding. */
export function warmNearbyStagePhoto(point: PhotoPoint, rounded?: PhotoPoint): void {
  const keys = [photoKey(point), ...(rounded ? [photoKey(rounded)] : [])];
  if (nearby?.keys.includes(keys[0] ?? "")) return;
  const value = gamePhoto(point, false, 350).then(async (photo) => {
    if (photo) await stagePhotoBytes(photo).catch(() => undefined);
    return photo;
  });
  nearby = { keys, value };
}

export async function launchStagePhoto(point: PhotoPoint): Promise<ScenePhoto | null> {
  const prefetched = nearby?.keys.includes(photoKey(point)) ? await nearby.value : undefined;
  return prefetched ?? gamePhoto(point);
}

const stageBytes = new Map<string, Promise<Blob>>();

/** Reuse the exact launch photo warmed in the lobby without writing it to persistent storage. */
export async function stagePhotoBytes(photo: ScenePhoto, signal?: AbortSignal): Promise<Blob> {
  if (photo.blob) return photo.blob;
  const api = await panoramaApi();
  if (!photo.src || new URL(photo.src, location.href).origin !== location.origin) {
    if (offlineOnly()) throw new Error("Live imagery is off in Offline only mode.");
    return api.photoBytes(photo, signal);
  }
  const key = photo.src;
  const cached = stageBytes.get(key);
  if (cached) {
    stageBytes.delete(key);
    stageBytes.set(key, cached);
    return cached;
  }
  // The short-lived local request is shared with an aim screen already opening.
  const request = api.photoBytes(photo, AbortSignal.timeout(8_000)).catch((error: unknown) => {
    if (stageBytes.get(key) === request) stageBytes.delete(key);
    throw error;
  });
  stageBytes.set(key, request);
  if (stageBytes.size > 5) {
    const old = stageBytes.keys().next().value;
    if (old) stageBytes.delete(old);
  }
  return request;
}

export async function localStagePhoto(point: PhotoPoint): Promise<ScenePhoto | null> {
  const api = await panoramaApi();
  const [bundled, favorites] = await Promise.all([
    api.readFeatured(),
    api.readFavorites().catch(() => []),
  ]);
  return api.nearestPhoto([...bundled, ...favorites], point);
}

export function launchPhotoOrigin(photo: ScenePhoto): string | undefined {
  const featured = featuredOrigin("photo-" + photo.id);
  if (featured) return featured.id;
  return coordinateOrigin("virtual", {
    latitudeDeg: photo.latitude,
    longitudeDeg: photo.longitude,
    heightMeters: 0,
  })?.id;
}
