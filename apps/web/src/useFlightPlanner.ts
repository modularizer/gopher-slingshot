/** Plan airborne releases without blocking the game, with a synchronous compatibility fallback. */
import { useEffect, useRef, useState } from "react";
import type { PlannedFlight, RangeResult, RangeSearch } from "./flightRangePlanner";
import { displayRange, requestedRange } from "./rangeIntent";

export function useFlightPlanner() {
  const [planning, setPlanning] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef<Worker | null>(null);
  const busy = useRef(false);
  useEffect(
    () => () => {
      active.current?.terminate();
    },
    [],
  );

  async function run(search: RangeSearch): Promise<PlannedFlight | undefined> {
    if (busy.current) return;
    busy.current = true;
    setPlanning(true);
    setMessage("");
    try {
      const result = await new Promise<RangeResult>((resolve, reject) => {
        try {
          const worker = new Worker(new URL("./flightRange.worker.ts", import.meta.url), {
            type: "module",
          });
          active.current = worker;
          worker.addEventListener(
            "message",
            (event: MessageEvent<RangeResult>) => {
              resolve(event.data);
            },
            { once: true },
          );
          worker.addEventListener(
            "error",
            () => {
              reject(new Error("Flight planner worker unavailable"));
            },
            { once: true },
          );
          worker.postMessage(search);
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      }).catch(async () => (await import("./flightRangePlanner")).planFlight(search));
      // Some terrain or launcher limits prevent the nominal pull from being reached. Use the
      // closest actual landing and let the replay show the committed shot.
      const flight = result.plan ?? result.nearest;
      if (flight) return flight;
      setMessage(
        `Couldn’t find a ${displayRange(search.meters)} landing with this launcher. Try a different pull or launcher.`,
      );
    } catch (error) {
      console.warn("Flight planning failed", error);
      setMessage("Couldn’t plan the shot. Try again or choose a different launcher.");
    } finally {
      active.current?.terminate();
      active.current = null;
      busy.current = false;
      setPlanning(false);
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
