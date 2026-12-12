/** Bound framebuffer pixels and adapt effect quality to sustained rendering load. */
import { ACESFilmicToneMapping, WebGLRenderer } from "three";

export function mainPixelRatio(
  native: number,
  width: number,
  height: number,
  compact: boolean,
  reduced = false,
): number {
  const cap = compact ? 1.25 : 1.55;
  const pixels = compact ? 1_050_000 : 2_250_000;
  const area = Math.max(1, width * height);
  return Math.min(native, cap, Math.sqrt(pixels / area)) * (reduced ? 0.76 : 1);
}

export function insetQuality(compact: boolean, reduced: boolean) {
  if (reduced) return { ratio: 0.62, samples: 0 };
  return compact ? { ratio: 0.82, samples: 0 } : { ratio: 1.12, samples: 2 };
}

export function isCompactCanvas(canvas: HTMLCanvasElement): boolean {
  return canvas.clientWidth < 700 || window.matchMedia("(pointer: coarse)").matches;
}

/** Initialize the shared stage renderer before installing the resize and recovery hooks. */
export function createStageRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: !isCompactCanvas(canvas),
    alpha: true,
    powerPreference: "low-power",
  });
  renderer.localClippingEnabled = true;
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  return renderer;
}

/** Apply a new backing-buffer size without changing the CSS viewport bounds. */
export function fitRenderBuffer(
  renderer: WebGLRenderer,
  canvas: HTMLCanvasElement,
  reduced = false,
): void {
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  const ratio = mainPixelRatio(
    window.devicePixelRatio,
    width,
    height,
    isCompactCanvas(canvas),
    reduced,
  );
  renderer.setDrawingBufferSize(width, height, ratio);
}

/** Consecutive render pressure lowers quality quickly; recovery deliberately takes longer. */
export function createRenderPressure() {
  let slow = 0;
  let fast = 0;
  let reduced = false;
  return {
    get reduced() {
      return reduced;
    },
    sample(durationMs: number, frameGapMs: number, targetMs: number): boolean {
      if (durationMs > targetMs * 0.72 || (frameGapMs > targetMs * 1.48 && frameGapMs < 150)) {
        slow++;
        fast = 0;
      } else {
        fast++;
        slow = Math.max(0, slow - 1);
      }
      const next = reduced ? fast < 140 : slow >= 12;
      if (next === reduced) return false;
      reduced = next;
      slow = 0;
      fast = 0;
      return true;
    },
  };
}
