/** Let the game film follow the same landed flight that the scored globe displays. */
import { aimAt, surfaceDistanceMeters, type PhysicalResult } from "@gopher/engine";
import { arrivalSearchRadius } from "../photoProviderChoice.mjs";
import { wildLandingTerrain } from "./wildLandingTerrain";
import { scoredFlightTrack } from "./engineFlightTrack";
import type { LaunchPresentation } from "./launchPresentation";

export function scoredPresentation(
  launch: LaunchPresentation,
  result: PhysicalResult,
): LaunchPresentation {
  if (result.status !== "landed" || !result.landing) return launch;
  const track = scoredFlightTrack(result);
  if (result.mode === "flight" && !track) return launch;
  const previous = result.trajectory.at(-2)?.position;
  return {
    ...launch,
    cinematic: { impact: "ground", angle: "Auto", ...(track ? { track } : {}) },
    arrival: result.landing,
    ...(previous ? { arrivalHeading: aimAt(previous, result.landing).azimuthDeg } : {}),
    arrivalTerrain: wildLandingTerrain(result.landing, result.impact?.surface),
    arrivalRadius: arrivalSearchRadius(surfaceDistanceMeters(result.start, result.landing)),
  };
}
