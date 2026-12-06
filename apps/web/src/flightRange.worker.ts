/** Solve the committed shot's range off the rendering thread. */
import { planFlight, type RangeSearch } from "./flightRangePlanner";

self.addEventListener("message", (event: MessageEvent<RangeSearch>) => {
  self.postMessage(planFlight(event.data));
});
