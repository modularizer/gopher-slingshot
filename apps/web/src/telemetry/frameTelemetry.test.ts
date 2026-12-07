/** Exercise refresh estimates and foreground-only, bounded sampling without a real renderer. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { frameWindow, watchVisibleFrames } from "./frameTelemetry";
import { capturePrivateFrames } from "./privateHistory";
import { visibleReadyScene } from "./loadTelemetry";
import type { TelemetryScreen } from "./telemetryEvents";

vi.mock("./privateHistory", () => ({ capturePrivateFrames: vi.fn() }));
vi.mock("./loadTelemetry", () => ({ visibleReadyScene: vi.fn() }));

const send = vi.fn();
let hidden: boolean;
let next: number;
const scheduled = new Map<number, FrameRequestCallback>();
function runFrame(at: number): void {
  for (const [id, callback] of [...scheduled]) {
    scheduled.delete(id);
    callback(at);
  }
}

beforeEach(() => {
  hidden = false;
  next = 0;
  scheduled.clear();
  vi.clearAllMocks();
  vi.mocked(capturePrivateFrames).mockReturnValue(send);
  vi.mocked(visibleReadyScene).mockImplementation((screen) =>
    screen === "aim" ? screen : undefined,
  );
  vi.stubGlobal("document", {
    get hidden() {
      return hidden;
    },
  });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    scheduled.set(++next, callback);
    return next;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => scheduled.delete(id));
  vi.stubGlobal("performance", {
    memory: { usedJSHeapSize: 42 * 1024 ** 2 },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("frame telemetry", () => {
  it("counts cadence and slow gaps using a short window", () => {
    const steady = frameWindow();
    for (let i = 0; i < 90; i++) expect(steady((i * 1000) / 60)).toBeUndefined();
    expect(steady(1500)).toEqual({ fps: 60, slowPercent: 0 });
    const slow = frameWindow();
    slow(0);
    slow(500);
    slow(1000);
    expect(slow(1500)).toEqual({ fps: 2, slowPercent: 100 });
  });

  it("records once per scene visit with rounded heap when exposed", () => {
    const watcher = watchVisibleFrames(() => "aim");
    watcher.check();
    watcher.check();
    expect(scheduled.size).toBe(1);
    runFrame(0);
    runFrame(1500);
    expect(send).toHaveBeenCalledExactlyOnceWith("aim", {
      fps: 1,
      slowPercent: 100,
      heapMiB: 48,
    });
    watcher.check();
    expect(scheduled.size).toBe(0);
  });

  it("drops background windows, and omits heap if unavailable", () => {
    vi.stubGlobal("performance", {});
    const watcher = watchVisibleFrames(() => "aim");
    watcher.check();
    runFrame(0);
    hidden = true;
    watcher.check();
    expect(scheduled.size).toBe(0);
    expect(send).not.toHaveBeenCalled();
    hidden = false;
    watcher.check();
    runFrame(1800);
    runFrame(3300);
    expect(send).toHaveBeenCalledExactlyOnceWith("aim", {
      fps: 1,
      slowPercent: 100,
    });
  });

  it("cancels when a different screen opens and caps attempts", () => {
    let screen: TelemetryScreen = "aim";
    const watcher = watchVisibleFrames(() => screen);
    for (let attempt = 0; attempt < 12; attempt++) {
      screen = "aim";
      watcher.check();
      expect(scheduled.size).toBe(1);
      screen = "settings";
      watcher.check();
      expect(scheduled.size).toBe(0);
    }
    screen = "aim";
    watcher.check();
    expect(scheduled.size).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it("does not schedule frames when private telemetry cannot report", () => {
    vi.mocked(capturePrivateFrames).mockReturnValue(undefined);
    const watcher = watchVisibleFrames(() => "aim");
    watcher.check();
    expect(scheduled.size).toBe(0);
  });
});
