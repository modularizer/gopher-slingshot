/** Sample visible 3D frame cadence, not GPU timing, without retaining individual frame times. */
import { capturePrivateFrames } from "./privateHistory";
import { visibleReadyScene, type ReadyScene } from "./loadTelemetry";
import type { TelemetryScreen } from "./telemetryEvents";

export type FrameSample = { fps: number; slowPercent: number; heapMiB?: number };

const windowMs = 1500;
const slowFrameMs = 50;
const heapStep = 16;

function heapMiB(): number | undefined {
  try {
    const api = performance as Performance & { memory?: { usedJSHeapSize?: number } };
    const bytes = api.memory?.usedJSHeapSize;
    if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) return;
    return Math.min(
      8192,
      Math.max(heapStep, Math.round(bytes / (1024 ** 2 * heapStep)) * heapStep),
    );
  } catch {
    return undefined;
  }
}

export function frameWindow() {
  let first: number | undefined;
  let last: number | undefined;
  let frames = 0;
  let slow = 0;
  return (at: number): FrameSample | undefined => {
    if (first === undefined || last === undefined) {
      first = last = at;
      return;
    }
    const gap = at - last;
    if (gap <= 0) return;
    last = at;
    frames++;
    if (gap >= slowFrameMs) slow++;
    const elapsed = at - first;
    if (elapsed < windowMs) return;
    return {
      fps: Math.min(240, Math.round((frames * 1000) / elapsed)),
      slowPercent: Math.round((slow * 100) / frames),
    };
  };
}

export function watchVisibleFrames(screenNow: () => TelemetryScreen | undefined) {
  const completed = new Map<ReadyScene, number>();
  let current: TelemetryScreen | undefined;
  let active: ReadyScene | undefined;
  let frame = 0;
  let attempts = 0;
  let sampledCurrent = false;

  function stop(): void {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    active = undefined;
  }
  function begin(
    scene: ReadyScene,
    record: NonNullable<ReturnType<typeof capturePrivateFrames>>,
  ): void {
    active = scene;
    attempts++;
    const collect = frameWindow();
    // No continuous monitoring, device-specific timers, or per-frame network events.
    function read(at: number): void {
      if (document.hidden) {
        stop();
        return;
      }
      const result = collect(at);
      if (!result) {
        frame = requestAnimationFrame(read);
        return;
      }
      stop();
      // Discard any window that ended after the scene or overlay changed.
      if (screenNow() !== scene || !visibleReadyScene(scene, true)) return;
      sampledCurrent = true;
      completed.set(scene, (completed.get(scene) ?? 0) + 1);
      const heap = heapMiB();
      try {
        record(scene, {
          ...result,
          ...(heap === undefined ? {} : { heapMiB: heap }),
        });
      } catch {
        // Telemetry errors must never interrupt the application.
      }
    }
    frame = requestAnimationFrame(read);
  }
  function availableScene(screen: TelemetryScreen): ReadyScene | undefined {
    if (typeof requestAnimationFrame !== "function") return;
    const scene = visibleReadyScene(screen, true);
    return scene && (completed.get(scene) ?? 0) < 2 ? scene : undefined;
  }
  function check(): void {
    const screen = screenNow();
    if (screen !== current) {
      current = screen;
      sampledCurrent = false;
      stop();
    }
    if (document.hidden) {
      stop();
      return;
    }
    if (!screen || active || sampledCurrent || attempts >= 12) return;
    const scene = availableScene(screen);
    if (!scene) return;
    const record = capturePrivateFrames();
    if (record) begin(scene, record);
  }

  return { check, stop };
}
