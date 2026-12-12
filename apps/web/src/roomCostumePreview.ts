/** Update one unlocked player's recent usable spotlight without claiming it. */
import type { RoomPlayer, RoomState } from "./room";
import { requiresChosenRoomName } from "./roomDisplayName";
import { uniqueNames } from "./roomNames";
import { costumeSharingAtThreshold, validCostume } from "./roomCostumes";

function isAvailable(state: RoomState, first: string): boolean {
  return (
    state.costumeSharing === true ||
    costumeSharingAtThreshold(state.players) ||
    !state.players.some((p) => !p.spectator && p.costumeId === first)
  );
}

function canPreview(player: RoomPlayer | undefined): player is RoomPlayer {
  return Boolean(player && !player.spectator && !player.costumeId);
}

export function previewRoomCostume(
  state: RoomState,
  id: string,
  preferences: readonly string[],
): RoomState {
  if (state.phase !== "lobby") return state;
  const player = state.players.find((p) => p.id === id);
  const first = preferences[0];
  if (!canPreview(player) || !validCostume(first) || !isAvailable(state, first)) return state;
  const costumePreferences = [
    ...new Set([first, ...(player.costumePreferences ?? []), ...preferences.filter(validCostume)]),
  ];
  if (costumePreferences.join() === player.costumePreferences?.join()) return state;
  const players = uniqueNames(
    state.players.map((p) => (p.id === id ? { ...p, costumePreferences } : p)),
    id,
    state.costumeSharing,
    state.largeRoomNames || requiresChosenRoomName(state.players),
  );
  return { ...state, players, revision: state.revision + 1 };
}
