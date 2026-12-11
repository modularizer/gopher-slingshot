/** Bridge animation playback to a countdown UI without rendering React every frame. */
export type AdvanceClockListener = (remainingMs: number, durationMs: number) => void;

export function createAdvanceClock() {
  let tenth = -1;
  let total = 0;
  return (elapsedMs: number, durationMs: number, listener?: AdvanceClockListener): void => {
    if (!listener) return;
    const remainingMs = Math.max(0, durationMs - elapsedMs);
    const next = Math.ceil(remainingMs / 100);
    if (next === tenth && durationMs === total) return;
    tenth = next;
    total = durationMs;
    listener(remainingMs, durationMs);
  };
}
