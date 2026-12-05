/** Where `/` sends the player: a public lobby by default, or a fresh private room. */
import { parsePublicRoom, publicRoomCode, publicRoomPresets } from "./publicLobby";

/** "private" or the code of one of the offered public lobbies. */
export type HomeDestination = string;
export const defaultHome: HomeDestination = "PUBLIC-2-10";
const key = "gopher-home-v1";

/** Whether `value` is a destination the setting may hold. */
export function validHome(value: unknown): value is HomeDestination {
  return (
    value === "private" ||
    (typeof value === "string" &&
      parsePublicRoom(value) !== null &&
      publicRoomPresets.some((rules) => publicRoomCode(rules) === value))
  );
}
/** Saved destination, or the default when unset, invalid or storage is unavailable. */
export function storedHome(): HomeDestination {
  try {
    const saved = localStorage.getItem(key);
    return validHome(saved) ? saved : defaultHome;
  } catch {
    return defaultHome;
  }
}
/** Persist the choice for this device. */
export function persistHome(value: HomeDestination): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Some private browsing contexts prohibit persistent storage.
  }
}
