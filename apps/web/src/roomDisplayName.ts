/** A large room asks participants to choose their own names, not use wardrobe defaults. */
import { cleanRoomName } from "./roomName";
import { isDefaultName } from "./roomNames";
import type { RoomPlayer } from "./room";

export const largeGameNameThreshold = 10;

export function requiresChosenRoomName(players: readonly RoomPlayer[]): boolean {
  return players.filter((player) => !player.spectator).length > largeGameNameThreshold;
}

export function isChosenRoomName(value: string): boolean {
  return !isDefaultName(cleanRoomName(value));
}

export function sameRoomNameCount(
  value: string,
  players: readonly RoomPlayer[],
  id: string,
): number {
  const candidate = cleanRoomName(value).toLowerCase();
  return players.filter(
    (player) =>
      player.id !== id &&
      !player.autoName &&
      (player.requestedName ?? player.name).toLowerCase() === candidate,
  ).length;
}
export function confirmedRoomName(code: string): string {
  try {
    return sessionStorage.getItem("gopher-confirmed-name:" + code) ?? "";
  } catch {
    return "";
  }
}
export function confirmRoomName(code: string, name: string): void {
  try {
    sessionStorage.setItem("gopher-confirmed-name:" + code, name);
  } catch {
    // The mounted prompt still remembers the submission without storage.
  }
}
