/** Pause an aim canvas on GPU context loss, then allow one browser-managed recovery. */
export function aimContextRecovery(
  canvas: HTMLCanvasElement,
  recoverable: boolean,
  onLost: (permanent: boolean) => void,
  onRestored: () => void,
) {
  let lost = false;
  let restored = false;

  function loss(event: Event): void {
    const permanent = restored || !recoverable;
    if (!permanent) event.preventDefault();
    lost = true;
    onLost(permanent);
  }

  function restore(): void {
    if (!recoverable || !lost || restored) return;
    lost = false;
    restored = true;
    onRestored();
  }

  canvas.addEventListener("webglcontextlost", loss);
  canvas.addEventListener("webglcontextrestored", restore);
  return {
    get lost(): boolean {
      return lost;
    },
    dispose(): void {
      canvas.removeEventListener("webglcontextlost", loss);
      canvas.removeEventListener("webglcontextrestored", restore);
    },
  };
}
