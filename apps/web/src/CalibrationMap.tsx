/**
 * A small pan-and-zoom satellite map for choosing where you stand and what you can see.
 * Tiles load from an online imagery service only while this map is open; nothing else in the
 * game depends on it, and the position never leaves this device.
 */
import { useOfflinePlay } from "./offlinePlay";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  fromViewport,
  maxZoom,
  minZoom,
  satelliteAttribution,
  satelliteTileUrl,
  toViewport,
  visibleTiles,
  type LatLon,
} from "./slippyMap";

export interface MapMarker {
  point: LatLon;
  label: string;
  kind: "you" | "landmark" | "pending";
}

interface View {
  center: LatLon;
  zoom: number;
}

/** Pixels a press may wander and still count as a tap rather than a pan. */
const tapSlop = 6;

function useBox(ref: React.RefObject<HTMLDivElement | null>): { width: number; height: number } {
  const [box, setBox] = useState({ width: 320, height: 280 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const watch = new ResizeObserver(() => {
      setBox({ width: element.clientWidth, height: element.clientHeight });
    });
    watch.observe(element);
    return () => {
      watch.disconnect();
    };
  }, [ref]);
  return box;
}

export function CalibrationMap({
  start,
  startZoom,
  markers,
  onTap,
  doubleTap = false,
  onMoveYou,
}: {
  start: LatLon;
  startZoom: number;
  markers: readonly MapMarker[];
  onTap: (point: LatLon) => void;
  /** Place only on a double tap, so a single tap or drag never moves anything. */
  doubleTap?: boolean;
  /** Called as the "You" dot is dragged. */
  onMoveYou: (point: LatLon) => void;
}): React.JSX.Element {
  const { offline } = useOfflinePlay();
  const frame = useRef<HTMLDivElement>(null);
  const { width, height } = useBox(frame);
  const [view, setView] = useState<View>({ center: start, zoom: startZoom });
  const press = useRef<{ x: number; y: number; moved: boolean } | undefined>(undefined);
  const lastTap = useRef<{ x: number; y: number; at: number } | undefined>(undefined);
  const { center, zoom } = view;
  // Fingers currently down, for pinch zoom: tiles come in whole zoom levels, so a pinch steps
  // the level each time the fingers have spread or closed by about half again.
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinchFrom = useRef<number | undefined>(undefined);

  function zoomBy(step: number): void {
    setView((was) => ({
      ...was,
      zoom: Math.max(minZoom, Math.min(maxZoom, was.zoom + step)),
    }));
  }
  function pinch(event: PointerEvent<HTMLDivElement>): boolean {
    if (!fingers.current.has(event.pointerId)) return false;
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const [a, b] = [...fingers.current.values()];
    if (!a || !b || pinchFrom.current === undefined) return false;
    const ratio = Math.hypot(a.x - b.x, a.y - b.y) / pinchFrom.current;
    if (ratio > 1.6 || ratio < 0.625) {
      zoomBy(ratio > 1 ? 1 : -1);
      pinchFrom.current = Math.hypot(a.x - b.x, a.y - b.y);
    }
    return true;
  }
  function lift(event: PointerEvent<HTMLDivElement>): void {
    fingers.current.delete(event.pointerId);
    if (fingers.current.size < 2) pinchFrom.current = undefined;
  }
  function pan(event: PointerEvent<HTMLDivElement>): void {
    if (pinch(event)) return;
    const held = press.current;
    if (!held) return;
    const dx = event.clientX - held.x;
    const dy = event.clientY - held.y;
    if (!held.moved && Math.hypot(dx, dy) < tapSlop) return;
    held.moved = true;
    held.x = event.clientX;
    held.y = event.clientY;
    setView((was) => ({
      ...was,
      center: fromViewport(
        { x: width / 2 - dx, y: height / 2 - dy },
        was.center,
        was.zoom,
        width,
        height,
      ),
    }));
  }
  function release(event: PointerEvent<HTMLDivElement>): void {
    lift(event);
    const held = press.current;
    press.current = undefined;
    if (!held || held.moved) return;
    if (doubleTap) {
      const before = lastTap.current;
      const now = { x: event.clientX, y: event.clientY, at: event.timeStamp };
      const again =
        before !== undefined &&
        now.at - before.at < 400 &&
        Math.hypot(now.x - before.x, now.y - before.y) < 30;
      lastTap.current = again ? undefined : now;
      if (!again) return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    onTap(
      fromViewport(
        { x: event.clientX - box.left, y: event.clientY - box.top },
        center,
        zoom,
        width,
        height,
      ),
    );
  }

  return (
    <div className="calibration-map-wrap">
      <div
        ref={frame}
        className="calibration-map"
        role="application"
        aria-label={
          doubleTap
            ? "Satellite map. Drag to move, double tap to mark where you are."
            : "Satellite map. Drag to move, tap to place a marker."
        }
        onPointerDown={(event) => {
          fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          if (fingers.current.size === 2) {
            const [a, b] = [...fingers.current.values()];
            pinchFrom.current = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : undefined;
            press.current = undefined;
          } else press.current = { x: event.clientX, y: event.clientY, moved: false };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={pan}
        onPointerUp={release}
        onWheel={(event) => {
          zoomBy(event.deltaY < 0 ? 1 : -1);
        }}
        onPointerCancel={(event) => {
          lift(event);
          press.current = undefined;
        }}
      >
        {!offline &&
          visibleTiles(center, zoom, width, height).map((tile) => (
            <img
              key={`${zoom.toString()}/${tile.x.toString()}/${tile.y.toString()}/${tile.left.toString()}`}
              src={satelliteTileUrl(zoom, tile.x, tile.y)}
              referrerPolicy="no-referrer"
              alt=""
              draggable={false}
              style={{ left: tile.left, top: tile.top }}
            />
          ))}
        {markers.map((marker) => {
          const at = toViewport(marker.point, center, zoom, width, height);
          return (
            <span
              key={`${marker.kind}-${marker.label}`}
              className="calibration-marker"
              data-kind={marker.kind}
              style={{ left: at.x, top: at.y }}
              {...(marker.kind === "you" && {
                onPointerDown: (event: PointerEvent<HTMLSpanElement>) => {
                  event.stopPropagation();
                  event.currentTarget.setPointerCapture(event.pointerId);
                },
                onPointerMove: (event: PointerEvent<HTMLSpanElement>) => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                  const box = frame.current?.getBoundingClientRect();
                  if (!box) return;
                  onMoveYou(
                    fromViewport(
                      { x: event.clientX - box.left, y: event.clientY - box.top },
                      center,
                      zoom,
                      width,
                      height,
                    ),
                  );
                },
              })}
            >
              <b aria-hidden="true" />
              {marker.label}
            </span>
          );
        })}
      </div>
      <div className="calibration-map-zoom">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => {
            zoomBy(1);
          }}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => {
            zoomBy(-1);
          }}
        >
          −
        </button>
      </div>
      <small className="calibration-map-credit">
        {offline ? "Satellite imagery is off in Offline only mode." : satelliteAttribution}
      </small>
    </div>
  );
}
