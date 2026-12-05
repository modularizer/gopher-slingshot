/** Handling of a player leaving the room in any phase. */
import { leaveLobby, type RoomState } from "./room";

/** A departing player leaves the lobby, or stops being awaited mid-round. */
export function departRoomPlayer(state: RoomState, id: string): RoomState {
  if (state.phase === "lobby") return leaveLobby(state, id);
  if (state.phase !== "aim" || id === state.hostId) return state;
  const player = state.players.find((member) => member.id === id);
  if (!player || player.spectator || player.submitted) return state;
  const players = state.players.map((member) =>
    member.id === id ? { ...member, spectator: true } : member,
  );
  const waiting = players.some((member) => !member.spectator && !member.submitted);
  return {
    ...state,
    players,
    phase: waiting ? "aim" : "reveal",
    revision: state.revision + 1,
  };
}
