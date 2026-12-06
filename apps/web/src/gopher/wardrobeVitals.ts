/** Mark rendered staging phases for slow-network regression tests and lobby benchmarks. */
export function publishWardrobe(
  canvas: HTMLCanvasElement,
  seats: number,
  loaded: number,
  detailed: number,
  deferred: boolean,
): void {
  const phase = detailed === seats ? "detailed" : detailed ? "upgrading" : "starter";
  canvas.dataset.loaded = String(loaded);
  canvas.dataset.starterSeats = String(seats);
  canvas.dataset.detailedSeats = String(detailed);
  canvas.dataset.wardrobePhase = phase;
  if (deferred) canvas.dataset.detailDeferred = "true";
  if (!canvas.dataset.starterMs)
    canvas.dataset.starterMs = Math.round(performance.now()).toString();
  if (phase === "detailed" && !canvas.dataset.detailMs)
    canvas.dataset.detailMs = Math.round(performance.now()).toString();
}
