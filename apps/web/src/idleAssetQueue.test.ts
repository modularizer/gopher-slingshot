/** The optional scene queue must not compete with wardrobe gestures or hidden tabs. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runIdleAssetQueue } from "./idleAssetQueue";

class Foreground extends EventTarget {
  closest(): this {
    return this;
  }
}

class TestDocument extends Foreground {
  hidden = false;
}

function pointer(type: string): Event {
  return Object.assign(new Event(type), { pointerId: 1 });
}

describe("idle asset queue", () => {
  const page = new TestDocument();
  beforeEach(() => {
    page.hidden = false;
    vi.useFakeTimers();
    vi.stubGlobal("Element", Foreground);
    vi.stubGlobal("document", page);
    vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("aborts on spin, stays paused while held, then restarts on a fresh signal", () => {
    const run = vi.fn<(signal: AbortSignal) => void>();
    const stop = runIdleAssetQueue(run, 240);
    vi.advanceTimersByTime(240);
    page.dispatchEvent(pointer("pointerdown"));
    expect(run.mock.calls[0]?.[0].aborted).toBe(true);
    vi.advanceTimersByTime(1_000);
    expect(run).toHaveBeenCalledTimes(1);
    page.dispatchEvent(pointer("pointerup"));
    vi.advanceTimersByTime(650);
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1]?.[0].aborted).toBe(false);
    stop();
    expect(run.mock.calls[1]?.[0].aborted).toBe(true);
  });

  it("does not fetch in a hidden tab and resumes on return", () => {
    const run = vi.fn<(signal: AbortSignal) => void>();
    page.hidden = true;
    const stop = runIdleAssetQueue(run, 240);
    vi.advanceTimersByTime(1_000);
    expect(run).not.toHaveBeenCalled();
    page.hidden = false;
    page.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(650);
    expect(run).toHaveBeenCalledOnce();
    stop();
  });
});
