/** Lobby membership, names, and replicated readiness. */
import { admitsGuest } from "./publicLobby";
import {
  costumeSharingAtThreshold,
  fillCostumes,
  hasOpenPlayerSeat,
  releaseDuplicates,
} from "./roomCostumes";
import { isDefaultName, uniqueNames } from "./roomNames";
import type { RoomPlayer, RoomState } from "./room";
import { requiresChosenRoomName } from "./roomDisplayName";
import { matchColorOrder } from "./roomMatchColors";

function tutorialMarker(tutorial: boolean, watching: boolean): { tutorial?: true } {
  return tutorial && !watching ? { tutorial: true } : {};
}

export function change(state: RoomState, patch: Partial<RoomState>, renamedId?: string): RoomState {
  const next = { ...state, ...patch, revision: state.revision + 1 };
  if (next.phase === "lobby") delete next.matchColorOrder;
  else next.matchColorOrder = matchColorOrder(next);
  if (costumeSharingAtThreshold(next.players)) next.costumeSharing = true;
  if (requiresChosenRoomName(next.players)) next.largeRoomNames = true;
  return {
    ...next,
    players: uniqueNames(next.players, renamedId, next.costumeSharing, next.largeRoomNames),
  };
}
function named(player: RoomPlayer, name: string): RoomPlayer {
  const rest: RoomPlayer = { ...player };
  delete rest.autoName;
  delete rest.requestedName;
  return isDefaultName(name) ? { ...rest, name, autoName: true } : { ...rest, name };
}
function scoringMarker(
  aim?: boolean,
  route?: boolean,
  landing?: boolean,
  longRoute?: boolean,
  sharedAim?: boolean,
  scoreAppeals?: boolean,
  robinHood?: boolean,
): Partial<RoomPlayer> {
  return {
    ...(aim && { supportsAimScoring: true }),
    ...(route && { supportsRouteScoring: true }),
    ...(landing && { supportsLandingScoring: true }),
    ...(longRoute && { supportsLongRouteScoring: true }),
    ...(sharedAim && { supportsSharedAim: true }),
    ...(scoreAppeals && { supportsScoreAppeals: true }),
    ...(robinHood && { supportsRobinHood: true }),
  };
}

function admittedRole(state: RoomState, spectator: boolean) {
  // Untimed, unplayed non-trivia rounds can accept another shooter without losing
  // anyone's shot or changing a deadline. Otherwise seat the guest at the next boundary.
  const openRound =
    state.phase === "aim" &&
    state.turnEndsAt == null &&
    !state.triviaPlayback &&
    state.firstShotAt == null &&
    state.results.length === 0 &&
    !state.courseRequirement;
  const watchOnly = spectator || !hasOpenPlayerSeat(state.players);
  return { watchOnly, spectator: watchOnly || (state.phase !== "lobby" && !openRound) };
}

export function joinRoom(
  state: RoomState,
  id: string,
  name: string,
  spectator: boolean,
  tutorial = false,
  supportsAimScoring?: boolean,
  supportsRouteScoring?: boolean,
  supportsLandingScoring?: boolean,
  supportsLongRouteScoring?: boolean,
  supportsSharedAim?: boolean,
  supportsScoreAppeals?: boolean,
  supportsRobinHood?: boolean,
): RoomState {
  if (id.length < 2 || id.length > 80 || name.length < 1 || name.length > 50) return state;
  const existing = state.players.find((p) => p.id === id);
  if (existing)
    return change(
      state,
      {
        players: state.players.map((p) =>
          p.id === id
            ? {
                ...named(p, name),
                ...scoringMarker(
                  supportsAimScoring,
                  supportsRouteScoring,
                  supportsLandingScoring,
                  supportsLongRouteScoring,
                  supportsSharedAim,
                  supportsScoreAppeals,
                  supportsRobinHood,
                ),
              }
            : p,
        ),
      },
      id,
    );
  if (!admitsGuest(state, spectator)) return state;
  const role = admittedRole(state, spectator);
  const players: RoomPlayer[] = [
    ...state.players,
    {
      id,
      name,
      ...scoringMarker(
        supportsAimScoring,
        supportsRouteScoring,
        supportsLandingScoring,
        supportsLongRouteScoring,
        supportsSharedAim,
        supportsScoreAppeals,
        supportsRobinHood,
      ),
      ...(isDefaultName(name) ? { autoName: true } : {}),
      ...tutorialMarker(tutorial, role.spectator),
      ...role,
      ready: false,
      submitted: false,
      total: 0,
    },
  ];
  return change(state, { players: settleJoinCostume(state, players, role.spectator) });
}

function settleJoinCostume(state: RoomState, players: RoomPlayer[], spectator: boolean) {
  return state.phase === "aim" && !spectator
    ? fillCostumes(players, state.costumeSharing)
    : players;
}
export function leaveLobby(state: RoomState, id: string): RoomState {
  if (state.phase !== "lobby" || state.hostId === id) return state;
  const players = state.players.filter((player) => player.id !== id);
  if (players.length === state.players.length) return state;
  return change(state, { players: releaseDuplicates(players, state.costumeSharing) });
}
export function renameRoomPlayer(state: RoomState, id: string, name: string): RoomState {
  const player = state.players.find((member) => member.id === id);
  const cleaned = name.trim();
  if (!player || cleaned.length < 1 || cleaned.length > 40) return state;
  if ((player.requestedName ?? player.name) === cleaned && !player.autoName) return state;
  if (player.autoName && isDefaultName(cleaned)) return state;
  return change(
    state,
    {
      players: state.players.map((member) => (member.id === id ? named(member, cleaned) : member)),
    },
    id,
  );
}
export function readyRoom(
  state: RoomState,
  id: string,
  ready: boolean,
  tutorial = false,
): RoomState {
  if (state.phase !== "lobby" || !state.players.some((p) => p.id === id && !p.spectator))
    return state;
  return change(state, {
    players: state.players.map((p) =>
      p.id === id ? { ...p, ready: ready && !tutorial, tutorial } : p,
    ),
  });
}
