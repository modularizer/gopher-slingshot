/** A rare cosmetic substitution based only on the authoritative landing, not the target. */
import type { LaunchPresentation } from "../gopher/launchPresentation";
import { selectVolcanoLanding } from "./volcanoLanding";

export function volcanoCameo(
  shot: LaunchPresentation,
  match: number,
  round: number,
): "volcano" | undefined {
  if (
    shot.mode !== "flight" ||
    !shot.arrival ||
    !shot.arrivalTerrain ||
    shot.arrivalTerrain === "ocean"
  )
    return;
  const region = selectVolcanoLanding({
    endpoint: { latitude: shot.arrival.latitudeDeg, longitude: shot.arrival.longitudeDeg },
    seed: match.toString() + ":" + round.toString(),
    surface: "land",
    travel: "flight",
  });
  return region ? "volcano" : undefined;
}
