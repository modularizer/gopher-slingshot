/** Measure lobby entry to required readiness separately from optional camera readiness. */
import { useEffect, useRef } from "react";
import { startTelemetryTiming } from "./elapsedTelemetry";

export function useSetupTiming(
  active: boolean,
  required: boolean,
  all: boolean,
  usingManual: boolean,
) {
  const episode = useRef<
    | {
        clock: ReturnType<typeof startTelemetryTiming>;
        reached: boolean;
      }
    | undefined
  >(undefined);
  useEffect(() => {
    if (!active) return;
    const state = { clock: startTelemetryTiming("setup"), reached: false };
    episode.current = state;
    return () => {
      if (!state.reached) state.clock?.sample("left");
      state.clock?.stop();
      episode.current = undefined;
    };
  }, [active]);
  useEffect(() => {
    if (!active || !required) return;
    const state = episode.current;
    if (!state) return;
    if (!state.reached) {
      state.reached = true;
      state.clock?.sample(usingManual ? "manual" : "ready");
    }
    if (all && !usingManual) {
      state.clock?.finish("all-ready");
      state.clock = undefined;
    }
  }, [active, required, all, usingManual]);
}

export function useMotionReadTiming(active: boolean, tracking: boolean, noReading: boolean) {
  const timer = useRef<ReturnType<typeof startTelemetryTiming>>(undefined);
  useEffect(() => {
    if (!active) return;
    const clock = startTelemetryTiming("permission.motion-reading");
    timer.current = clock;
    return () => {
      clock?.finish("cancelled");
      timer.current = undefined;
    };
  }, [active]);
  useEffect(() => {
    if (tracking) timer.current?.finish("ready");
    else if (noReading) timer.current?.sample("no-reading");
  }, [tracking, noReading]);
}
