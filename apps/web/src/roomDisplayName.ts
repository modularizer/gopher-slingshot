/** Multiplayer display-name admission and large-room duplicate name policy. */
import { cleanRoomName } from "./roomName";
import { isDefaultName } from "./roomNames";
import type { RoomPlayer } from "./room";

export const largeGameNameThreshold = 10;

export function requiresChosenRoomName(players: readonly RoomPlayer[]): boolean {
  return players.filter((player) => !player.spectator).length > largeGameNameThreshold;
}

export function isChosenRoomName(value: string): boolean {
  return !isDefaultName(cleanRoomName(value)) && cleanRoomName(value).toLowerCase() !== "gopher";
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
/** Solo can use its character name; a saved chosen name admits a multiplayer guest. */
export function multiplayerNameRequired(solo: boolean | undefined, name: string): boolean {
  return !solo && !isChosenRoomName(name);
}
