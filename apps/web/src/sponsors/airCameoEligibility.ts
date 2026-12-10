/** Keep orbital shots out of the cloud band and aircraft above the launch terrain. */
import type { EngineFlightTrack } from "../gopher/engineFlightTrack";
import type { ReplayCameo } from "./cameoSchedule";

function flightPeak(track: EngineFlightTrack | undefined): {
  altitude: number;
  aboveStart: number;
} {
  const start = track?.points[0]?.heightMeters ?? 0;
  const altitude =
    track?.points.reduce((max, point) => Math.max(max, point.heightMeters), start) ?? 0;
  return { altitude, aboveStart: altitude - start };
}

export function filterAirCameos(
  options: readonly ReplayCameo[],
  track: EngineFlightTrack | undefined,
): ReplayCameo[] {
  const peak = flightPeak(track);
  return options.filter((id) => {
    switch (id) {
      case "orbital-sandwich":
      case "space-window-wash":
        return peak.altitude >= 65_000 && peak.aboveStart >= 55_000;
      case "cloud-cup":
        return peak.aboveStart >= 2_500;
      case "window-seat":
        return peak.aboveStart >= 6_500;
      case "dinosaur-carry":
      case "broom-chase":
      case "carry-on-bird":
        return peak.aboveStart >= 350;
      default:
        return true;
    }
  });
}
