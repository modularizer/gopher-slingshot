/** A static-at-rest, Canvas 2D presence globe. No model downloads or render loop. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { countryPoints } from "./activityCountryPoints";
import { flightEarthPreview } from "./gopher/flightEarthPreview";
import type { ActivityCounts } from "./publicActivityWire";

type Countries = ActivityCounts["countries"];
type Point = readonly [number, number];
const size = 192;
const radius = size / 2 - 2;
const radians = Math.PI / 180;
const defaultView = [22, -32] as const;
const labels = new Intl.DisplayNames(undefined, { type: "region", fallback: "code" });
const gopher = import.meta.env.BASE_URL + "guide/welcome.webp";

function paintGlobe(context: CanvasRenderingContext2D, texture: ImageData, view: Point): void {
  const { data, width, height } = texture;
  const frame = context.createImageData(size, size);
  const sin = Math.sin(view[0] * radians);
  const cos = Math.cos(view[0] * radians);
  const longitude = view[1] * radians;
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
      const v = Math.max(0, Math.min(height - 1, Math.floor((0.5 - lat / Math.PI) * height)));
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

function markerPosition([lat, lng]: Point, view: Point): CSSProperties | undefined {
  const tilt = view[0] * radians;
  const angle = (lng - view[1]) * radians;
  const north = Math.sin(lat * radians);
  const ring = Math.cos(lat * radians);
  const forward = Math.cos(angle) * ring;
  if (Math.sin(tilt) * north + Math.cos(tilt) * forward < 0.13) return;
  const x = Math.sin(angle) * ring;
  const y = Math.cos(tilt) * north - Math.sin(tilt) * forward;
  return { left: `${String(50 + x * 48)}%`, top: `${String(50 - y * 48)}%` };
}

function readTexture(texture: HTMLImageElement): ImageData | undefined {
  const source = document.createElement("canvas");
  source.width = Math.min(480, texture.naturalWidth);
  source.height = Math.min(240, texture.naturalHeight);
  const pixels = source.getContext("2d");
  if (!pixels) return;
  pixels.drawImage(texture, 0, 0, source.width, source.height);
  return pixels.getImageData(0, 0, source.width, source.height);
}

function GlobeMap({ view, regions, online }: { view: Point; regions: Countries; online: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [textureData, setTexture] = useState<ImageData>();
  useEffect(() => {
    const preview = new Image();
    const detail = new Image();
    let refined = false;
    preview.onload = () => {
      if (!refined) setTexture(readTexture(preview));
    };
    detail.onload = () => {
      const pixels = readTexture(detail);
      if (!pixels) return;
      refined = true;
      setTexture(pixels);
    };
    preview.src = flightEarthPreview;
    // Reuse the Earth texture that the replay and offline install already cache.
    detail.src = import.meta.env.BASE_URL + "launch-scenes/flight-earth.webp";
    return () => {
      preview.onload = null;
      detail.onload = null;
    };
  }, []);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context && textureData) paintGlobe(context, textureData, view);
  }, [textureData, view]);
  const useFigures = online <= 30 && regions.reduce((sum, { count }) => sum + count, 0) <= 24;
  return (
    <div className="online-activity-map" aria-hidden="true">
      <canvas ref={canvas} className="online-activity-globe" width={size} height={size} />
      {regions.map(({ country, count }) => {
        const anchor = countryPoints[country];
        const style = anchor && markerPosition(anchor, view);
        if (!style) return null;
        return useFigures && count <= 8 ? (
          <span className="online-globe-marker online-globe-critters" key={country} style={style}>
            {Array.from({ length: count }, (_, index) => (
              <span
                className="online-crowd-gopher"
                key={index}
                style={{ "--crowd-jerry": `url("${gopher}")` } as CSSProperties}
              />
            ))}
          </span>
        ) : (
          <span className="online-globe-marker online-globe-dot" key={country} style={style}>
            {count.toLocaleString()}
          </span>
        );
      })}
    </div>
  );
}

export function OnlineActivityGlobe({ regions, online }: { regions: Countries; online: number }) {
  const [focus, setFocus] = useState<string>();
  const selected = focus ?? regions.find(({ country }) => countryPoints[country])?.country;
  const view = (selected && countryPoints[selected]) || defaultView;
  return (
    <>
      <GlobeMap view={view} regions={regions} online={online} />
      {regions.length > 0 && (
        <ul className="online-map-regions" aria-label="Countries shared by players">
          {regions.map(({ country, count }) => (
            <li key={country}>
              {countryPoints[country] ? (
                <button
                  type="button"
                  className="secondary"
                  aria-pressed={selected === country}
                  onClick={() => {
                    setFocus(country);
                  }}
                >
                  {labels.of(country)} · {count.toLocaleString()}
                </button>
              ) : (
                <span>
                  {labels.of(country)} · {count.toLocaleString()}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
