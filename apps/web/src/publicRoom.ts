/** Blind room views carry completed scores only. */
import type { RoomState } from "./room";
/** Never disclose hidden shot results before the authority-approved reveal. */
export function publicRoom(state: RoomState): RoomState {
  return state.phase === "aim" && state.blind
    ? {
        ...state,
        results: [],
        players: state.players.map((p) => ({
          ...p,
          total: p.total - (state.results.find((r) => r.playerId === p.id)?.score ?? 0),
        })),
      }
    : state;
}
