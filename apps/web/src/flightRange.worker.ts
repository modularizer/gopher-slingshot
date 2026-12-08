/** Solve the committed shot's range off the rendering thread. */
import { planFlight, type RangeSearch } from "./flightRangePlanner";

import type { FlightWorkerProbe } from "./flightWorkerProtocol";

self.addEventListener("message", (event: MessageEvent<RangeSearch | FlightWorkerProbe>) => {
  if ("kind" in event.data) {
    self.postMessage({ kind: "ready" });
    return;
  }
  self.postMessage(planFlight(event.data));
});
