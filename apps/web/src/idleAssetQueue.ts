/** Let active wardrobe gestures and hidden tabs take precedence over speculative downloads. */
const wardrobe = ".wardrobe-inline, .wardrobe-modal, .round-aim";
const gestureRestMs = 650;

/** Start after a quiet interval and abort on input; resume after the gesture and settle time. */
export function runIdleAssetQueue(run: (signal: AbortSignal) => void, delayMs: number): () => void {
  const pointers = new Set<number>();
  let active: AbortController | undefined;
  let timer: number | undefined;

  function cancel(): void {
    window.clearTimeout(timer);
    active?.abort();
    active = undefined;
  }

  function schedule(waitMs: number): void {
    cancel();
    if (document.hidden || pointers.size) return;
    timer = window.setTimeout(() => {
      active = new AbortController();
      run(active.signal);
    }, waitMs);
  }

  function isForeground(event: Event): boolean {
    return event.target instanceof Element && event.target.closest(wardrobe) !== null;
  }

  function hold(event: PointerEvent): void {
    if (!isForeground(event)) return;
    pointers.add(event.pointerId);
    cancel();
  }

  function release(event: PointerEvent): void {
    if (pointers.delete(event.pointerId)) schedule(gestureRestMs);
  }

  function keyboard(event: KeyboardEvent): void {
    if (isForeground(event)) schedule(gestureRestMs);
  }

  function visibility(): void {
    pointers.clear();
    schedule(gestureRestMs);
  }

  document.addEventListener("pointerdown", hold, true);
  document.addEventListener("pointerup", release, true);
  document.addEventListener("pointercancel", release, true);
  document.addEventListener("keydown", keyboard, true);
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("blur", visibility);
  schedule(delayMs);

  return () => {
    cancel();
    document.removeEventListener("pointerdown", hold, true);
    document.removeEventListener("pointerup", release, true);
    document.removeEventListener("pointercancel", release, true);
    document.removeEventListener("keydown", keyboard, true);
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("blur", visibility);
  };
}
