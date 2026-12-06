/** Follow the underground, underwater, and above-ground chapters without overlapping beds. */
import { oceanDigBreachSeconds, oceanDigSurfaceSeconds } from "../gopher/oceanDigEmergence";
import { tunnelLandSeconds, tunnelPopSeconds } from "../gopher/cinematicTunnelPath";
import type { WildTerrain } from "../gopher/wildLandingTerrain";
import { impactCue, replaySound, rescueCue } from "./replaySound";

export function tunnelReplayAudio(terrain: WildTerrain | undefined, contact: number) {
  const ocean = terrain === "ocean";
  const dirt = replaySound("loop_tunnel");
  const water = ocean ? replaySound("loop_water") : undefined;
  const rescue = rescueCue(terrain);
  const bore = ocean ? oceanDigBreachSeconds : tunnelPopSeconds;
  return {
    update(seconds: number): void {
      if (!dirt.step(seconds)) return;
      dirt.sample(seconds < bore ? 0.16 : 0, 1000);
      dirt.at(0.45, "dig_entry");
      dirt.at(1.3, "dig_scrabble");
      dirt.at(tunnelPopSeconds - 0.84, "dig_climb");
      if (water) {
        water.sample(seconds >= bore && seconds < oceanDigSurfaceSeconds ? 0.24 : 0, 1600);
        dirt.at(oceanDigBreachSeconds, "seabed_breach");
        dirt.at(oceanDigBreachSeconds + 0.35, "swim_up");
        dirt.at(oceanDigSurfaceSeconds, "surface_gasp");
      } else {
        dirt.at(tunnelPopSeconds, "soil_pop");
        dirt.at(tunnelLandSeconds, impactCue(terrain, false));
      }
      if (rescue) {
        dirt.at(contact + 0.75, rescue);
        dirt.at(contact + 3.1, "rescued");
      }
    },
    dispose(): void {
      dirt.dispose();
      water?.dispose();
    },
  };
}
