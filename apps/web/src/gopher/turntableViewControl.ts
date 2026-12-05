/** Bridge between pointer gestures, the camera layout, and the view math. */
import { idleView, panView, zoomAt, type TurntableViewState } from "./turntableView";

export function createViewControl(
  canvas: HTMLCanvasElement,
  apply: (view: TurntableViewState) => void,
  repaint: () => void,
) {
  let view: TurntableViewState = idleView;

  function set(next: TurntableViewState): void {
    view = next;
    apply(next);
    canvas.dataset.zoom = next.zoom.toFixed(2);
    repaint();
  }

  return {
    zoom: (x: number, y: number, factor: number): void => {
      const bounds = canvas.getBoundingClientRect();
      set(
        zoomAt(
          view,
          ((x - bounds.left) / Math.max(1, bounds.width)) * 2 - 1,
          1 - ((y - bounds.top) / Math.max(1, bounds.height)) * 2,
          factor,
        ),
      );
    },
    pan: (dx: number, dy: number): void => {
      set(
        panView(
          view,
          (2 * dx) / Math.max(1, canvas.clientWidth),
          (-2 * dy) / Math.max(1, canvas.clientHeight),
        ),
      );
    },
    zoomBy: (factor: number): void => {
      set(zoomAt(view, 0, 0, factor));
    },
    reset: (): void => {
      set(idleView);
    },
  };
}
