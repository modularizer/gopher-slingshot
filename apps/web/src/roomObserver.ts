/** Authoritative observer transitions preserve submitted shots and defer active-round re-entry. */
import type { RoomPlayer, RoomState } from "./room";
import { requiresChosenRoomName } from "./roomDisplayName";
import { uniqueNames } from "./roomNames";
import { hasOpenPlayerSeat, releaseDuplicates } from "./roomCostumes";

function costumePreference(player: RoomPlayer): string[] {
  const choices = player.costumePreferences ?? [];
  return player.costumeId ? [...new Set([player.costumeId, ...choices])] : choices;
}

function lobbyRole(player: RoomPlayer, observing: boolean, hostId: string): RoomPlayer {
  const next = { ...player };
  delete next.costumeId;
  delete next.tentativeCostume;
  const choices = costumePreference(player);
  if (choices.length) next.costumePreferences = choices;
  return {
    ...next,
    spectator: observing,
    watchOnly: observing,
    ready: !observing && player.id === hostId,
  };
}

function roundRole(player: RoomPlayer, observing: boolean): RoomPlayer {
  const next = { ...player, watchOnly: observing, spectator: true };
  if (observing && player.costumeId) {
    next.tentativeCostume = true;
    next.costumePreferences = costumePreference(player);
  }
  return next;
}

function phaseAfterObserver(state: RoomState, players: RoomPlayer[]): RoomState["phase"] {
  if (state.phase !== "aim") return state.phase;
  const active = players.filter((p) => !p.spectator);
  if (!active.length && !state.results.length) return "aim";
  return active.every((p) => p.submitted) ? "reveal" : "aim";
}

export function setRoomObserver(state: RoomState, id: string, observing: boolean): RoomState {
  const player = state.players.find((p) => p.id === id);
  if (!player || player.watchOnly === observing) return state;
  const lobby = state.phase === "lobby";
  if (lobby && !observing && !hasOpenPlayerSeat(state.players)) return state;
  const next = lobby ? lobbyRole(player, observing, state.hostId) : roundRole(player, observing);
  const updated = state.players.map((p) => (p.id === id ? next : p));
  const sharedNames = state.largeRoomNames === true || requiresChosenRoomName(updated);
  const players = lobby
    ? uniqueNames(
        releaseDuplicates(updated, state.costumeSharing),
        id,
        state.costumeSharing,
        sharedNames,
      )
    : updated;
  return {
    ...state,
    players,
    ...(sharedNames && { largeRoomNames: true }),
    revision: state.revision + 1,
    phase: phaseAfterObserver(state, players),
  };
}
