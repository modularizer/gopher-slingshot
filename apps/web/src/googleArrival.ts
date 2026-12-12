/** Optional live Google comparison for the arrival shot only. Never uses the offline cache. */
import { offlineOnly } from "./offlinePlay";
import { combinedAbort } from "./combinedAbort";
import { gamePhoto, panoramaApi, type PhotoPoint, type ScenePhoto } from "./mapillaryPhotos";
import { googleIsWorthSwitching } from "./photoProviderChoice.mjs";

export interface ArrivalAsset {
  photo: ScenePhoto;
  distance: number;
  canvas?: HTMLCanvasElement;
  reportUrl?: string;
}

interface Candidate {
  id: string;
  latitude: number;
  longitude: number;
  distanceMeters: number;
  /** Compass heading (degrees clockwise from north) of the image centre column. */
  heading: number;
  load(signal?: AbortSignal): Promise<{
    canvas: HTMLCanvasElement;
    copyright: string;
    reportUrl: string;
  }>;
}

let value = "";
export function configureArrivalAccess(credential: string): void {
  value = credential.trim();
}
export function hasArrivalAccess(): boolean {
  return !offlineOnly() && Boolean(value);
}
function assetUrl(file: string): string {
  return new URL(import.meta.env.BASE_URL + "street-view-lab/" + file, location.href).href;
}
export async function unlockArrivalAccess(passphrase: string): Promise<boolean> {
  const [config, format] = await Promise.all([
    import(/* @vite-ignore */ assetUrl("deployment.mjs")) as Promise<{
      checksum: string;
    }>,
    import(/* @vite-ignore */ assetUrl("credentials.mjs")) as Promise<{
      readPacket(packet: string, passphrase: string): Promise<string>;
    }>,
  ]);
  if (!config.checksum) return false;
  configureArrivalAccess(await format.readPacket(config.checksum, passphrase));
  return true;
}
async function googleCandidate(
  point: PhotoPoint,
  radius: number,
  signal: AbortSignal,
): Promise<Candidate | null> {
  if (!hasArrivalAccess()) return null;
  const apiKey = value;
  const provider = await (import(/* @vite-ignore */ assetUrl("provider.mjs")) as Promise<{
    probePanorama(
      input: PhotoPoint & {
        apiKey: string;
        signal: AbortSignal;
        radius: number;
      },
    ): Promise<Candidate | null>;
  }>);
  if (signal.aborted || apiKey !== value || offlineOnly()) return null;
  return provider.probePanorama({ ...point, apiKey, signal, radius });
}
async function loadGoogle(
  candidate: Candidate,
  access: string,
  signal: AbortSignal,
): Promise<ArrivalAsset | null> {
  try {
    signal.throwIfAborted();
    if (offlineOnly()) return null;
    const loaded = await candidate.load(signal);
    signal.throwIfAborted();
    if (value !== access) return null;
    return {
      photo: {
        id: "google-" + candidate.id,
        label: "Google Street View",
        latitude: candidate.latitude,
        longitude: candidate.longitude,
        centerHeading: candidate.heading,
        attribution: loaded.copyright,
        sourceUrl: "https://maps.google.com/",
        licenseUrl: "https://maps.google.com/help/terms_maps/",
      },
      canvas: loaded.canvas,
      distance: Math.round(candidate.distanceMeters),
      reportUrl: loaded.reportUrl,
    };
  } catch {
    return null;
  }
}

export async function arrivalAsset(
  point: PhotoPoint,
  radius: number,
  signal: AbortSignal,
): Promise<ArrivalAsset | null> {
  const access = value;
  const probeSignal = combinedAbort(signal, AbortSignal.timeout(3800));
  const [mapillary, google] = await Promise.all([
    gamePhoto(point, true, radius),
    googleCandidate(point, radius, probeSignal).catch(() => null),
  ]);
  const distance = mapillary && (await panoramaApi()).separation(point, mapillary);
  const fallback =
    mapillary && typeof distance === "number"
      ? { photo: mapillary, distance: Math.round(distance) }
      : null;
  if (
    !google ||
    value !== access ||
    !googleIsWorthSwitching(distance, google.distanceMeters, radius)
  )
    return fallback;
  return (await loadGoogle(google, access, signal)) ?? fallback;
}
