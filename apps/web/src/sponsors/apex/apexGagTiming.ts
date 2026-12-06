/** Optional physical apex hold inserts time without modifying the flight trajectory. */
import type { CinematicRoute } from "../../gopher/cinematicFlight";

export type ApexCameoId = "burrow" | "fizz";
export const APEX_GAG_EXTRA_SECONDS = 2.5;
export const APEX_GAG_PLAY_SECONDS = 2.86;

export function extendApex(route: CinematicRoute, cameo: ApexCameoId | undefined): CinematicRoute {
  if (!cameo) return route;
  const start = route.playbackTime(route.apex);
  const end = start + APEX_GAG_EXTRA_SECONDS;
  return {
    ...route,
    playbackTime: (path) =>
      route.playbackTime(path) + (path > route.apex ? APEX_GAG_EXTRA_SECONDS : 0),
    frame(seconds) {
      if (seconds < start) return route.frame(seconds);
      // Resume on the original apex hold afterward. Its own duration is not lost, and
      // every timestamp after the original peak shifts by exactly the added dwell.
      if (seconds >= end) return route.frame(seconds - APEX_GAG_EXTRA_SECONDS);
      return { ...route.frame(start), time: route.apex, hold: 0, hovering: true };
    },
  };
}
