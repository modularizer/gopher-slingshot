/** Keep the small handheld wardrobe crisp without using full-screen gameplay pixel budgets. */
import type { WebGLRenderer } from "three";
import { fitRenderBuffer } from "./renderBudget";

const handheldPixelBudget = 560_000;

/** Nearly native pixels for a settled mobile picker; reserve memory by bounding its area. */
export function wardrobePixelRatio(
  native: number,
  width: number,
  height: number,
  reduced = false,
): number {
  const area = Math.max(1, width * height);
  const sharp = Math.min(native, 2.6, Math.sqrt(handheldPixelBudget / area));
  return reduced ? Math.min(1.6, sharp) : sharp;
}

/** Resize only the drawing buffer; canvas size and camera framing are untouched. */
export function fitWardrobeBuffer(
  renderer: WebGLRenderer,
  canvas: HTMLCanvasElement,
  compact: boolean,
  reduced: boolean,
): void {
  if (!compact) {
    fitRenderBuffer(renderer, canvas, reduced);
    return;
  }
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  const ratio = wardrobePixelRatio(window.devicePixelRatio, width, height, reduced);
  renderer.setDrawingBufferSize(width, height, ratio);
}

/** Drop quality only while the handheld picker is animating, not while looking at a costume. */
export function createWardrobeBuffer(
  renderer: WebGLRenderer,
  canvas: HTMLCanvasElement,
  compact: () => boolean,
) {
  let low = false;
  const resize = (): void => {
    fitWardrobeBuffer(renderer, canvas, compact(), low);
  };
  return {
    resize,
    adapt(active: boolean, pressured: boolean): boolean {
      const reduced = pressured && (!compact() || active);
      if (reduced === low) return false;
      low = reduced;
      resize();
      return true;
    },
  };
}
