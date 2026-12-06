/** Zoom and pan of the wardrobe camera, in normalized device units (frame spans -1..1). */
/** Share a small mobile zoom between the live camera and its first-paint poster. */
export function wardrobeFraming(compact: boolean): number {
  return compact ? 1.13 : 1.04;
}

export interface TurntableViewState {
  zoom: number;
  x: number;
  y: number;
}

export const minZoom = 1;
export const maxZoom = 4;
export const idleView: TurntableViewState = { zoom: 1, x: 0, y: 0 };

/** Keep the zoomed picture covering the whole frame so no empty edge shows. */
export function clampView({ zoom, x, y }: TurntableViewState): TurntableViewState {
  const z = Math.min(maxZoom, Math.max(minZoom, zoom));
  const limit = z - 1;
  return {
    zoom: z,
    x: Math.min(limit, Math.max(-limit, x)) + 0,
    y: Math.min(limit, Math.max(-limit, y)) + 0,
  };
}

/** Scale by `factor` while the picture under (nx, ny) stays under that point. */
export function zoomAt(
  view: TurntableViewState,
  nx: number,
  ny: number,
  factor: number,
): TurntableViewState {
  const zoom = Math.min(maxZoom, Math.max(minZoom, view.zoom * factor));
  const ratio = zoom / view.zoom;
  return clampView({
    zoom,
    x: nx - ratio * (nx - view.x),
    y: ny - ratio * (ny - view.y),
  });
}

export function panView(view: TurntableViewState, dx: number, dy: number): TurntableViewState {
  return clampView({ ...view, x: view.x + dx, y: view.y + dy });
}

/** Exponential so equal wheel travel always scales by the same ratio. */
export function wheelFactor(deltaY: number, deltaMode: number): number {
  const pixels = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
  return Math.exp(-Math.max(-300, Math.min(300, pixels)) * 0.0022);
}

/** Zoom keys: plus/minus step the zoom, zero goes home. */
export function zoomKeyFactor(key: string): number | "reset" | undefined {
  if (key === "+" || key === "=") return 1.4;
  if (key === "-" || key === "_") return 1 / 1.4;
  return key === "0" ? "reset" : undefined;
}
