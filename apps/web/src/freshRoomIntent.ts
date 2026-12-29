/** Keep a tab's newly-created room valid across reloads before its first hello. */
import type { AppRoute } from "./roomRouting";
import type { TabStorage } from "./tabStorage";

const key = "gopher-fresh-room-v1";
const lifetimeMs = 10 * 60 * 1000;

export function preserveFreshRoomIntent(
  route: AppRoute,
  explicitCreate: boolean,
  now: number,
  storage: TabStorage,
): AppRoute {
  if (route.screen !== "room") return route;
  if (route.fresh || explicitCreate) {
    storage.setItem(key, route.code + ":" + String(now));
    return { ...route, fresh: true };
  }
  const [code, stamp] = (storage.getItem(key) ?? "").split(":");
  const age = now - Number(stamp);
  return code === route.code && age >= 0 && age <= lifetimeMs ? { ...route, fresh: true } : route;
}
