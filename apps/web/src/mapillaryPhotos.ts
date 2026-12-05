/** Tab-local Mapillary opt-in and lazy access to licensed offline panoramas. */
import { useSyncExternalStore } from "react";
import type { GeoPoint } from "@gopher/engine";
import { featuredOrigin } from "./featuredOrigins";
import { coordinateOrigin } from "./launchOrigins";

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
let state = { enabled: Boolean(token), generation: 0 };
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
  state = { enabled: Boolean(token), generation: state.generation + 1 };
  listeners.forEach((listener) => {
    listener();
  });
}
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
  if (!token) throw new Error("Mapillary lookup is off or no token was bundled in this build.");
  const active = token;
  return (await panoramaApi()).findMapillaryPhoto(point, active, signal, radius);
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
  const local = service.nearestPhoto([...featured, ...saved], point, radius);
  if (!token || (local && (!compareLive || service.separation(local, point) < 0.5))) return local;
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

export function launchPhotoOrigin(photo: ScenePhoto): string | undefined {
  const featured = featuredOrigin("photo-" + photo.id);
  if (featured) return featured.id;
  return coordinateOrigin("virtual", {
    latitudeDeg: photo.latitude,
    longitudeDeg: photo.longitude,
    heightMeters: 0,
  })?.id;
}
