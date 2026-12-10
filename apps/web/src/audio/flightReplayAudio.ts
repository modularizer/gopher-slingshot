/** Soundtrack for a rendered flight, keyed to the same clock as its poses. */
import { cinematicContactSeconds, fade, type CinematicRoute } from "../gopher/cinematicFlight";
import type { WildTerrain } from "../gopher/wildLandingTerrain";
import { playCue } from "./gameAudio";
import { impactCue, replaySound, rescueCue } from "./replaySound";

function playbackAt(route: CinematicRoute, time: number | undefined, offset = 0) {
  return time === undefined ? undefined : route.playbackTime(time) + offset;
}

export function flightReplayAudio(
  route: CinematicRoute,
  terrain: WildTerrain | undefined,
  rescue: boolean,
  impactAt: number,
  rescueDelay = 0,
) {
  const audio = replaySound("loop_air");
  const birds = playbackAt(route, route.passes.birds);
  const plane = playbackAt(route, route.passes.plane);
  const storm = playbackAt(route, route.crossing("storm"), 0.3);
  const pickup = rescue ? rescueCue(terrain) : undefined;
  const rescueAt = impactAt + rescueDelay;
  const impact = impactCue(terrain, route.impact === "building");
  let heardBell = false;
  return {
    update(seconds: number, frame: ReturnType<CinematicRoute["frame"]>, height: number): void {
      if (!audio.step(seconds)) return;
      if (frame.hovering && !heardBell) {
        heardBell = true;
        playCue("weightless_bell", { gain: 0.68 });
      }
      const air = fade(0, 0.35, seconds) * (1 - fade(impactAt - 0.12, impactAt, seconds));
      const density = 1 - 0.9 * fade(12, 58, height);
      const dive = fade(route.apex, cinematicContactSeconds, frame.time);
      audio.sample(
        air * density * (frame.hovering ? 0.012 : 0.13 + dive * 0.16),
        720 + 3100 * dive,
      );
      audio.at(birds, "bird_pass");
      audio.at(plane, "plane_pass");
      audio.at(storm, "storm_flash", { gain: 0.28 });
      audio.at(impactAt, impact);
      if (pickup) audio.at(rescueAt + 0.75, pickup);
      if (rescue && terrain === "ocean") audio.at(rescueAt + 2, "rescue_rope");
      if (rescue) audio.at(rescueAt + 3.1, "rescued");
    },
    dispose(): void {
      audio.dispose();
    },
  };
}
