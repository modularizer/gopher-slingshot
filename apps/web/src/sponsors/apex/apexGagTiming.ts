/** Optional physical apex hold inserts time without modifying the flight trajectory. */
import type { WildTerrain } from "../../gopher/wildLandingTerrain";
import type { CinematicRoute } from "../../gopher/cinematicFlight";

export const AIR_CAMEOS = [
  "orbital-sandwich",
  "carry-on-bird",
  "window-seat",
  "space-window-wash",
  "cloud-cup",
] as const;
export const broomChaseCameo = "broom-chase" as const;
export const dinosaurCameo = "dinosaur-carry" as const;
export const dinosaurLandingSeconds = 3.4;
export type AirCameoId =
  (typeof AIR_CAMEOS)[number] | typeof broomChaseCameo | typeof dinosaurCameo;
export const pocketMapCameo = "flight-pocket-map" as const;
export type ApexCameoId = "burrow" | "fizz" | AirCameoId | typeof pocketMapCameo;
export const APEX_GAG_EXTRA_SECONDS = 2.5;
export const APEX_GAG_PLAY_SECONDS = 2.86;

const newGagSeconds = {
  "orbital-sandwich": 6.9,
  "carry-on-bird": 5.67,
  "window-seat": 6.25,
  "space-window-wash": 7.1,
  "cloud-cup": 7.15,
  "broom-chase": 7.4,
  "dinosaur-carry": 7.2,
} as const;

export function isAirCameo(id: string): id is AirCameoId {
  return id === broomChaseCameo || id === dinosaurCameo || AIR_CAMEOS.some((gag) => id === gag);
}

export function airGagExtra(id: ApexCameoId | undefined): number {
  if (!id) return 0;
  return isAirCameo(id) ? newGagSeconds[id] - 0.3 : APEX_GAG_EXTRA_SECONDS;
}

export function airGagPlaySeconds(id: ApexCameoId): number {
  return isAirCameo(id) ? newGagSeconds[id] : APEX_GAG_PLAY_SECONDS;
}

export function daylightCameo(id: ApexCameoId): boolean {
  return (
    id === "carry-on-bird" ||
    id === "window-seat" ||
    id === "cloud-cup" ||
    id === broomChaseCameo ||
    id === dinosaurCameo
  );
}

export function airGagAnchor(route: CinematicRoute, id: ApexCameoId): number {
  if (!daylightCameo(id)) return route.apex;
  if (id === "cloud-cup") {
    const cloud = route.crossing("cloud") ?? route.apex * 0.64;
    return Math.min(route.apex * 0.85, Math.max(route.apex * 0.53, cloud));
  }
  if (id === broomChaseCameo || id === dinosaurCameo) return route.apex * 0.65;
  if (id === "carry-on-bird") {
    return Math.min(route.apex * 0.62, route.passes.birds ?? route.apex * 0.48);
  }
  return Math.min(
    route.apex * 0.9,
    route.passes.plane ?? route.crossing("cloud") ?? route.apex * 0.67,
  );
}

export function extendApex(route: CinematicRoute, cameo: ApexCameoId | undefined): CinematicRoute {
  if (!cameo) return route;
  const anchor = airGagAnchor(route, cameo);
  const start = route.playbackTime(anchor);
  const dwell = airGagExtra(cameo);
  const end = start + dwell;
  return {
    ...route,
    playbackTime: (path) => route.playbackTime(path) + (path > anchor ? dwell : 0),
    frame(seconds) {
      if (seconds < start) return route.frame(seconds);
      // Resume on the original apex hold afterward. Its own duration is not lost, and
      // every timestamp after the original peak shifts by exactly the added dwell.
      if (seconds >= end) return route.frame(seconds - dwell);
      return { ...route.frame(start), time: anchor, hold: 0, hovering: true };
    },
  };
}

export function dinosaurLandingAllowed(terrain: WildTerrain | undefined): boolean {
  return terrain !== undefined && terrain !== "ocean";
}
