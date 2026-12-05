/** Let the game film follow the same landed flight that the scored globe displays. */
import { surfaceDistanceMeters, type PhysicalResult } from "@gopher/engine";
import { arrivalSearchRadius } from "../photoProviderChoice.mjs";
import { scoredFlightTrack } from "./engineFlightTrack";
import type { LaunchPresentation } from "./launchPresentation";

export function scoredPresentation(
  launch: LaunchPresentation,
  result: PhysicalResult,
): LaunchPresentation {
  if (result.status !== "landed" || !result.landing) return launch;
  const track = scoredFlightTrack(result);
  if (result.mode === "flight" && !track) return launch;
  return {
    ...launch,
    cinematic: { impact: "ground", angle: "Auto", ...(track ? { track } : {}) },
    arrival: result.landing,
    arrivalRadius: arrivalSearchRadius(surfaceDistanceMeters(result.start, result.landing)),
  };
}
