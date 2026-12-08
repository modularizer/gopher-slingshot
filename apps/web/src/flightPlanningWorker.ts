/** One fire-time solver request, with a bounded wait and ownership of its background worker. */
import type { RangeResult, RangeSearch } from "./flightRangePlanner";
import type { FlightWorkerReady } from "./flightWorkerProtocol";

export const flightWorkerWaitMs = 12000;
export const flightWorkerStartupMs = 45000;
export const flightWorkerTimeout = new Error("Flight planning timed out. Try launching again.");

/** Reject silent or canceled work and terminate it, so a late result cannot fire a shot. */
export function requestFlightPlan(search: RangeSearch, signal: AbortSignal): Promise<RangeResult> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Flight planning canceled", "AbortError"));
      return;
    }
    const worker = new Worker(new URL("./flightRange.worker.ts", import.meta.url), {
      type: "module",
    });
    let finished = false;
    let ready = false;
    function finish(settle: () => void): void {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      worker.terminate();
      settle();
    }
    function cancel(): void {
      finish(() => {
        reject(new DOMException("Flight planning canceled", "AbortError"));
      });
    }
    function timedOut(): void {
      finish(() => {
        reject(flightWorkerTimeout);
      });
    }
    // The terrain worker can be a cold download. Bound that separately from CPU time.
    let timer = setTimeout(timedOut, flightWorkerStartupMs);
    signal.addEventListener("abort", cancel, { once: true });
    function post(message: unknown): void {
      try {
        worker.postMessage(message);
      } catch (error) {
        finish(() => {
          reject(error instanceof Error ? error : new Error(String(error)));
        });
      }
    }
    worker.addEventListener("message", (event: MessageEvent<RangeResult | FlightWorkerReady>) => {
      if (finished) return;
      const response = event.data;
      if ("kind" in response) {
        if (ready) return;
        ready = true;
        clearTimeout(timer);
        timer = setTimeout(timedOut, flightWorkerWaitMs);
        post(search);
      } else if (ready) {
        finish(() => {
          resolve(response);
        });
      }
    });
    const unavailable = (): void => {
      finish(() => {
        reject(new Error("Flight planner worker unavailable"));
      });
    };
    worker.addEventListener("error", unavailable);
    worker.addEventListener("messageerror", unavailable);
    post({ kind: "wait-for-ready" });
  });
}
