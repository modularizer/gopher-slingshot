/** Retire hidden views' GPU contexts without invalidating a canvas React is about to reuse. */
import type { WebGLRenderer } from "three";

export function releaseRenderer(
  renderer: Pick<WebGLRenderer, "dispose" | "forceContextLoss">,
  canvas: Pick<HTMLCanvasElement, "isConnected">,
): void {
  renderer.dispose();
  // React removes a view's canvas before its passive cleanup. During an effect restart the
  // same canvas is still connected and the next renderer inherits its existing WebGL context.
  if (!canvas.isConnected) renderer.forceContextLoss();
}
