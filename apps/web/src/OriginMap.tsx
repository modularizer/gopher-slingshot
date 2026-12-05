/** Offline world map for a rough pin; the coordinate fields supply exact positioning. */
import { useEffect, useRef } from "react";
import { terrainProvider } from "./terrain";

const width = 360;
const height = 180;
let terrain: ImageData | undefined;

type Pin = { lat: number; lon: number };
function mapTerrain(ctx: CanvasRenderingContext2D): ImageData {
  if (terrain) return terrain;
  const image = ctx.createImageData(width, height);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const meters = terrainProvider.elevationMetersAt(89.5 - row, column - 179.5);
      const offset = (row * width + column) * 4;
      const land = meters >= 0;
      const relief = Math.min(58, Math.max(0, meters / 66));
      image.data[offset] = land ? 64 + relief : 16;
      image.data[offset + 1] = land ? 101 + relief : 47;
      image.data[offset + 2] = land ? 77 + relief : 68;
      image.data[offset + 3] = 255;
    }
  }
  terrain = image;
  return image;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function OriginMap({
  pin,
  choose,
}: {
  pin: Pin | undefined;
  choose: (pin: Pin) => void;
}): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.putImageData(mapTerrain(ctx), 0, 0);
    if (!pin) return;
    const x = ((pin.lon + 180) * width) / 360;
    const y = ((90 - pin.lat) * height) / 180;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#ffe7ad";
    ctx.fill();
    ctx.strokeStyle = "#152c35";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }, [pin]);
  return (
    <canvas
      ref={canvas}
      width={width}
      height={height}
      className="launch-origin-map"
      role="img"
      aria-label="World map for a rough launch pin. Use the coordinate fields for exact location."
      tabIndex={0}
      onClick={(event) => {
        const area = event.currentTarget.getBoundingClientRect();
        const x = (event.clientX - area.left) / area.width;
        const y = (event.clientY - area.top) / area.height;
        choose({
          lon: clamp(x * 360 - 180, -180, 180),
          lat: clamp(90 - y * 180, -90, 90),
        });
      }}
      onKeyDown={(event) => {
        const moves: Partial<Record<string, Pin>> = {
          ArrowUp: { lat: 1, lon: 0 },
          ArrowDown: { lat: -1, lon: 0 },
          ArrowLeft: { lat: 0, lon: -1 },
          ArrowRight: { lat: 0, lon: 1 },
        };
        const shift = moves[event.key];
        if (!shift) return;
        event.preventDefault();
        choose({
          lat: clamp((pin?.lat ?? 0) + shift.lat, -90, 90),
          lon: clamp((pin?.lon ?? 0) + shift.lon, -180, 180),
        });
      }}
    />
  );
}
