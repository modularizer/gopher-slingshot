/** Project the game's small Earth texture onto a still globe without using WebGL. */
import { useEffect, useRef } from "react";
import { flightEarthPreview } from "./gopher/flightEarthPreview";

const size = 160;
const tilt = (22 * Math.PI) / 180;
const longitude = (-32 * Math.PI) / 180;
const radius = size / 2 - 2;

function paintGlobe(context: CanvasRenderingContext2D, texture: ImageData): void {
  const { data, width, height } = texture;
  const frame = context.createImageData(size, size);
  const sin = Math.sin(tilt);
  const cos = Math.cos(tilt);
  for (let y = 0; y < size; y += 1) {
    const north = (size / 2 - y - 0.5) / radius;
    for (let x = 0; x < size; x += 1) {
      const east = (x + 0.5 - size / 2) / radius;
      const depth = 1 - north ** 2 - east ** 2;
      if (depth <= 0) continue;
      const forward = Math.sqrt(depth);
      const lat = Math.asin(north * cos + forward * sin);
      const lng = Math.atan2(east, forward * cos - north * sin) + longitude;
      const u = ((Math.floor(((lng + Math.PI) / (2 * Math.PI)) * width) % width) + width) % width;
      const v = Math.min(height - 1, Math.floor((0.5 - lat / Math.PI) * height));
      const src = (v * width + u) * 4;
      const dst = (y * size + x) * 4;
      const light = 0.73 + 0.38 * Math.max(0, forward * 0.76 + north * 0.57 - east * 0.3);
      const air = (1 - forward) ** 3 * 0.46;
      frame.data[dst] = (data[src] ?? 0) * light * (1 - air) + 70 * air;
      frame.data[dst + 1] = (data[src + 1] ?? 0) * light * (1 - air) + 143 * air;
      frame.data[dst + 2] = (data[src + 2] ?? 0) * light * (1 - air) + 174 * air;
      frame.data[dst + 3] = Math.min(255, depth * radius * 165);
    }
  }
  context.putImageData(frame, 0, 0);
}

export function OnlineActivityGlobe(): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const texture = new Image();
    texture.onload = () => {
      const source = document.createElement("canvas");
      source.width = texture.naturalWidth;
      source.height = texture.naturalHeight;
      const pixels = source.getContext("2d");
      if (!pixels) return;
      pixels.drawImage(texture, 0, 0);
      paintGlobe(context, pixels.getImageData(0, 0, source.width, source.height));
    };
    texture.src = flightEarthPreview;
    return () => {
      texture.onload = null;
    };
  }, []);
  return (
    <canvas
      ref={canvas}
      className="online-activity-globe"
      width={size}
      height={size}
      aria-hidden="true"
    />
  );
}
