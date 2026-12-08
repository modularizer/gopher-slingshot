/** Plan airborne releases without blocking the game, with a synchronous compatibility fallback. */
import { useEffect, useRef, useState } from "react";
import type { PlannedFlight, RangeSearch } from "./flightRangePlanner";
import { flightWorkerTimeout, requestFlightPlan } from "./flightPlanningWorker";
import { displayRange, requestedRange } from "./rangeIntent";

async function planInSupportedRuntime(search: RangeSearch, signal: AbortSignal) {
  if (typeof Worker === "function") return requestFlightPlan(search, signal);
  const { planFlight } = await import("./flightRangePlanner");
  signal.throwIfAborted();
  return planFlight(search);
}

export function useFlightPlanner() {
  const [planning, setPlanning] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef<AbortController | null>(null);
  const busy = useRef(false);
  useEffect(
    () => () => {
      active.current?.abort();
    },
    [],
  );

  async function run(search: RangeSearch): Promise<PlannedFlight | undefined> {
    if (busy.current) return;
    busy.current = true;
    setPlanning(true);
    setMessage("");
    const attempt = new AbortController();
    active.current = attempt;
    try {
      const result = await planInSupportedRuntime(search, attempt.signal);
      if (attempt.signal.aborted) return;
      // Some terrain or launcher limits prevent the nominal pull from being reached. Use the
      // closest actual landing and let the replay show the committed shot.
      const flight = result.plan ?? result.nearest;
      if (flight) return flight;
      setMessage(
        `Couldn’t find a ${displayRange(search.meters)} landing with this launcher. Try a different pull or launcher.`,
      );
    } catch (error) {
      if (attempt.signal.aborted) return;
      if (error === flightWorkerTimeout) {
        setMessage(flightWorkerTimeout.message);
        return;
      }
      console.warn("Flight planning failed", error);
      setMessage("Couldn’t plan the shot. Try again or choose a different launcher.");
    } finally {
      if (active.current === attempt) {
        active.current = null;
        busy.current = false;
        if (!attempt.signal.aborted) setPlanning(false);
      }
    }
    return undefined;
  }

  async function prepare(
    search: Omit<RangeSearch, "meters">,
    elevation: number,
    pull: number,
    preferManualElevation = false,
  ): Promise<{ elevation: number; power: number } | undefined> {
    if (busy.current) return;
    if (elevation < 0) return { elevation, power: 100 };
    if (pull <= 0) return;
    return run({
      ...search,
      meters: requestedRange(search.launcher.range, pull),
      preferredElevation: preferManualElevation ? elevation : undefined,
    });
  }
  return {
    prepare,
    planning,
    message,
    clear: () => {
      setMessage("");
    },
  };
}
