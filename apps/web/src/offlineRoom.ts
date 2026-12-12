/** Solo copies are isolated from multiplayer rooms and preserve a room's configured course. */
import { gameOf } from "./games";
import { roomAddress } from "./roomRouting";
import type { AppRoute } from "./roomRouting";
import type { RoomState } from "./room";
import { writeRoomRules } from "./roomRuleQuery";

export function localRoomRoute(route: AppRoute, makeCode: () => string): AppRoute {
  if (route.screen === "public" || route.screen === "controller") return { screen: "home" };
  if (route.screen !== "room" || route.solo) return route;
  return { ...route, code: route.fresh ? route.code : makeCode(), fresh: true, solo: true };
}

export function switchRoomAddress(
  state: RoomState,
  base: string,
  code: string,
  offline: boolean,
  search: string,
): string {
  const previous = new URLSearchParams(search);
  const params = new URLSearchParams();
  writeRoomRules(params, state);
  for (const key of ["seed", "c", "cal"]) {
    const value = previous.get(key);
    if (value) params.set(key, value);
  }
  if (offline) params.set("solo", "1");
  else params.delete("solo");
  const query = params.toString();
  return roomAddress(base, code, gameOf(state)) + (query ? "?" + query : "");
}
