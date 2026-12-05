/** Solve range and optionally project the real takeoff off the rendering thread. */
import { planFlight } from "./flightRangePlanner";
import { buildAimTrajectory, type FlightPlannerRequest } from "./aimTrajectory";

self.addEventListener("message", (event: MessageEvent<FlightPlannerRequest>) => {
  const result = planFlight(event.data);
  // At the edge of reach no exact plan exists; still show the closest solved arc.
  const flight = result.plan ?? result.nearest;
  if (flight && event.data.wantGuide) {
    self.postMessage({
      ...result,
      guide: buildAimTrajectory(event.data, flight),
    });
  } else {
    self.postMessage(result);
  }
});
