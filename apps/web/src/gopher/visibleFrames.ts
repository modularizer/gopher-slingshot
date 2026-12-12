/** Demand-driven animation frames that stop in background tabs and outside the viewport. */
export function visibleFrames(
  canvas: HTMLCanvasElement,
  draw: (now: number) => number | undefined,
  resume?: () => void,
) {
  let frame = 0;
  let timer = 0;
  let intersecting = true;
  let stopped = false;

  function cancel(): void {
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    frame = 0;
    timer = 0;
  }

  function visible(): boolean {
    return !stopped && intersecting && !document.hidden;
  }

  function wake(): void {
    if (timer) {
      window.clearTimeout(timer);
      timer = 0;
    }
    if (visible() && !frame) frame = requestAnimationFrame(tick);
  }

  function tick(now: number): void {
    frame = 0;
    if (!visible()) return;
    const again = draw(now);
    if (again === undefined || !visible()) return;
    if (again === 0) wake();
    else if (!frame) timer = window.setTimeout(wake, again);
  }

  function visibility(): void {
    if (!visible()) cancel();
    else {
      resume?.();
      wake();
    }
  }

  const intersection = new IntersectionObserver(([entry]) => {
    intersecting = entry?.isIntersecting ?? true;
    visibility();
  });
  intersection.observe(canvas);
  document.addEventListener("visibilitychange", visibility);
  return {
    get visible() {
      return visible();
    },
    wake,
    /** Rebind after the canvas moves from the offscreen parking element into the lobby. */
    reobserve(): void {
      if (stopped) return;
      intersection.unobserve(canvas);
      intersection.takeRecords();
      intersecting = true;
      intersection.observe(canvas);
      visibility();
    },
    dispose(): void {
      stopped = true;
      cancel();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", visibility);
    },
  };
}
