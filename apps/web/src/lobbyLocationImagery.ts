/** Warm only the first calibration viewport and the approved nearby launch photo. */
import { offlineOnly } from "./offlinePlay";
import { photoPoint, warmNearbyStagePhoto } from "./mapillaryPhotos";
import { resolveOrigin, resolveCoordinateOrigin } from "./launchOrigins";
import { sharedLocationId } from "./roomEach";
import { calibrationStartZoom, satelliteTileUrl, visibleTiles } from "./slippyMap";

export function calibrationWarmTiles(point: { latitudeDeg: number; longitudeDeg: number }) {
  // One normal viewport, not a tile pyramid or offline export.
  return visibleTiles(point, calibrationStartZoom, 460, 352)
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, 9)
    .map(({ x, y }) => satelliteTileUrl(calibrationStartZoom, x, y));
}

function distance(tile: { left: number; top: number }): number {
  return Math.hypot(tile.left - 102, tile.top - 48);
}

const warmed = new Set<string>();
export function warmLobbyLocation(id: string): void {
  if (offlineOnly()) return;
  const fix = resolveCoordinateOrigin(id);
  if (!fix || !id.startsWith("geo:gps:") || warmed.has(id)) return;
  if (warmed.size >= 3) warmed.clear();
  warmed.add(id);
  for (const url of calibrationWarmTiles(fix.point)) {
    const image = new Image();
    image.referrerPolicy = "no-referrer";
    image.fetchPriority = "low";
    image.src = url;
  }
  const shared = sharedLocationId(id);
  const rounded = shared ? resolveOrigin(shared) : undefined;
  warmNearbyStagePhoto(photoPoint(fix.point), rounded && photoPoint(rounded.point));
}
