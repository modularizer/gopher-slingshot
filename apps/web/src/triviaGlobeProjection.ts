/** A still orthographic Earth view facing the true answer pin, with no WebGL requirement. */
import type { GeoPoint } from "@gopher/engine";
import { earthTexture } from "./matchGlobeTexture";

const rads = Math.PI / 180;
type Coordinates = Pick<GeoPoint, "latitudeDeg" | "longitudeDeg">;

export function triviaGlobePoint(
  center: Coordinates,
  x: number,
  y: number,
): Coordinates | undefined {
  const radiusSquared = x * x + y * y;
  if (radiusSquared > 1) return undefined;
  const depth = Math.sqrt(1 - radiusSquared);
  const sinLat = Math.sin(center.latitudeDeg * rads);
  const cosLat = Math.cos(center.latitudeDeg * rads);
  const latitude = Math.asin(Math.max(-1, Math.min(1, y * cosLat + depth * sinLat)));
  const longitude = center.longitudeDeg + Math.atan2(x, depth * cosLat - y * sinLat) / rads;
  return {
    latitudeDeg: latitude / rads,
    longitudeDeg: ((longitude + 540) % 360) - 180,
  };
}

export function paintTriviaGlobe(canvas: HTMLCanvasElement, center: Coordinates): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const texture = earthTexture();
  const source = texture.image as HTMLCanvasElement;
  texture.dispose(); // The shared source canvas remains owned by the Earth texture module.
  const data = source.getContext("2d")?.getImageData(0, 0, source.width, source.height).data;
  if (!data) return;
  const size = canvas.width;
  const radius = size / 2;
  const pixels = ctx.createImageData(size, size);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = (col + 0.5 - radius) / radius;
      const y = (radius - row - 0.5) / radius;
      const place = triviaGlobePoint(center, x, y);
      if (!place) continue;
      const srcX = Math.floor(((place.longitudeDeg + 180) / 360) * source.width);
      const srcY = Math.min(
        source.height - 1,
        Math.floor(((90 - place.latitudeDeg) / 180) * source.height),
      );
      const src = (srcY * source.width + srcX) * 4;
      const dst = (row * size + col) * 4;
      const shade = 0.67 + 0.33 * Math.sqrt(Math.max(0, 1 - x * x - y * y));
      for (let channel = 0; channel < 3; channel++) {
        pixels.data[dst + channel] = (data[src + channel] ?? 0) * shade;
      }
      pixels.data[dst + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
}
