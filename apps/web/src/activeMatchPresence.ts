/** Only the host announces an active match. No room or participant identifiers leave this helper. */
import type { RoomState } from "./room";
import type { MatchPresence } from "./publicActivityWire";

export function activeMatchPresence(
  state: RoomState | null,
  self: string,
): MatchPresence | undefined {
  if (!state || self !== state.hostId) return;
  if (state.phase !== "aim" && state.phase !== "reveal") return;
  const players = state.players.filter(({ spectator }) => !spectator).length;
  return players === 0 ? undefined : players > 1 ? "group" : "solo";
}
