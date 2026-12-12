/** Bounded monotonic timing for explicitly enrolled playtests; never sends a wall-clock stamp. */
import { capturePrivateMeasurements } from "./privateHistory";
import type { LoadKey, ReadyScene } from "./loadTelemetry";
import type { TelemetryScreen } from "./telemetryEvents";

export type TimingScope =
  | `screen.${TelemetryScreen}`
  | `permission.${"location" | "camera" | "motion" | "motion-reading"}`
  | `load.scene-${ReadyScene}`
  | "setup";
export type TimingOutcome =
  | "left"
  | "ready"
  | "all-ready"
  | "manual"
  | "granted"
  | "denied"
  | "timeout"
  | "unsupported"
  | "unavailable"
  | "no-camera"
  | "busy"
  | "cancelled"
  | "no-reading"
  | "no-response"
  | "https"
  | "pending";
export type TimingKey =
  `duration.${TimingScope}.${TimingOutcome}` | LoadKey | "duration.comms.voice";
export type TimingSample = { elapsedMs: number; visibleMs: number };
const unit = 100;
const cap = 30 * 60 * 1000;
function quantize(ms: number): number {
  return Math.min(cap, Math.max(0, Math.round(ms / unit) * unit));
}

export function measurementSample(elapsed: number, visible: number): TimingSample {
  return { elapsedMs: quantize(elapsed), visibleMs: quantize(Math.min(elapsed, visible)) };
}

export function trackElapsed(start: number, initiallyVisible: boolean) {
  let visible = initiallyVisible;
  let last = start;
  let foreground = 0;
  function update(at: number, next: boolean): void {
    if (visible) foreground += Math.max(0, at - last);
    last = Math.max(at, last);
    visible = next;
  }
  return {
    update,
    sample(at: number): TimingSample {
      update(at, visible);
      return measurementSample(last - start, foreground);
    },
  };
}

export function startTelemetryTiming(scope: TimingScope) {
  const record = capturePrivateMeasurements();
  if (!record) return;
  const clock = trackElapsed(performance.now(), !document.hidden);
  const update = (): void => {
    clock.update(performance.now(), !document.hidden);
  };
  document.addEventListener("visibilitychange", update);
  let finished = false;
  const limit = window.setTimeout(stop, cap);
  function sample(outcome: TimingOutcome): void {
    if (finished) return;
    record?.(`duration.${scope}.${outcome}`, clock.sample(performance.now()));
  }
  function stop(): void {
    finished = true;
    window.clearTimeout(limit);
    document.removeEventListener("visibilitychange", update);
  }
  return {
    sample,
    stop,
    finish(outcome: TimingOutcome): void {
      sample(outcome);
      stop();
    },
  };
}
