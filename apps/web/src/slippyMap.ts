/**
 * Web-Mercator tile math for the calibration map: converts between geographic points and pixels
 * in the 256-pixel-tile world at a zoom level, and names satellite tile URLs. Pure and offline;
 * fetching tiles is the caller's choice.
 */
export const tileSize = 256;
/** Initial zoom for a calibration map centred on a known location. */
export const calibrationStartZoom = 18;
export const minZoom = 3;
export const maxZoom = 19;
/** Esri's public imagery layer. Optional online help for calibration; the game never needs it. */
export const satelliteAttribution = "Imagery © Esri, Maxar, Earthstar Geographics";

export interface LatLon {
  latitudeDeg: number;
  longitudeDeg: number;
}
export interface WorldPixel {
  x: number;
  y: number;
}

const maxLatitude = 85.0511287798;

function worldSize(zoom: number): number {
  return tileSize * 2 ** zoom;
}

/** Pixel position of a point in the whole-world image at `zoom`, origin at the north-west corner. */
export function toWorldPixel(point: LatLon, zoom: number): WorldPixel {
  const size = worldSize(zoom);
  const latitude = Math.max(-maxLatitude, Math.min(maxLatitude, point.latitudeDeg));
  const sine = Math.sin((latitude * Math.PI) / 180);
  return {
    x: ((point.longitudeDeg + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * size,
  };
}

/** The point under a world pixel at `zoom`; the inverse of {@link toWorldPixel}. */
export function fromWorldPixel(pixel: WorldPixel, zoom: number): LatLon {
  const size = worldSize(zoom);
  const n = Math.PI - (2 * Math.PI * pixel.y) / size;
  return {
    latitudeDeg: (Math.atan(Math.sinh(n)) * 180) / Math.PI,
    longitudeDeg: (pixel.x / size) * 360 - 180,
  };
}

/** Satellite tile image URL for tile column `x`, row `y` at `zoom`. */
export function satelliteTileUrl(zoom: number, x: number, y: number): string {
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom.toString()}/${y.toString()}/${x.toString()}`;
}

export interface VisibleTile {
  x: number;
  y: number;
  /** Where the tile's top-left corner sits in the viewport, pixels. */
  left: number;
  top: number;
}

/** The tiles covering a `width` by `height` viewport centred on `center` at `zoom`. */
export function visibleTiles(
  center: LatLon,
  zoom: number,
  width: number,
  height: number,
): VisibleTile[] {
  const middle = toWorldPixel(center, zoom);
  const originX = middle.x - width / 2;
  const originY = middle.y - height / 2;
  const count = 2 ** zoom;
  const tiles: VisibleTile[] = [];
  for (
    let row = Math.floor(originY / tileSize);
    row <= Math.floor((originY + height) / tileSize);
    row++
  ) {
    if (row < 0 || row >= count) continue;
    for (
      let col = Math.floor(originX / tileSize);
      col <= Math.floor((originX + width) / tileSize);
      col++
    ) {
      tiles.push({
        x: ((col % count) + count) % count,
        y: row,
        left: col * tileSize - originX,
        top: row * tileSize - originY,
      });
    }
  }
  return tiles;
}

/** Viewport pixel of a point, for drawing markers over the tiles. */
export function toViewport(
  point: LatLon,
  center: LatLon,
  zoom: number,
  width: number,
  height: number,
): WorldPixel {
  const at = toWorldPixel(point, zoom);
  const middle = toWorldPixel(center, zoom);
  return { x: at.x - middle.x + width / 2, y: at.y - middle.y + height / 2 };
}

/** The point under a viewport pixel. */
export function fromViewport(
  pixel: WorldPixel,
  center: LatLon,
  zoom: number,
  width: number,
  height: number,
): LatLon {
  const middle = toWorldPixel(center, zoom);
  return fromWorldPixel(
    { x: middle.x + pixel.x - width / 2, y: middle.y + pixel.y - height / 2 },
    zoom,
  );
}
