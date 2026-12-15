/** File and settle this player's replicated courtroom cases. */
import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { RoomConnection } from "./roomConnection";
import { applyRoomAppeal, courtWaitMs, type AppealCommand } from "./roomAppeals";
import type { RoomState } from "./room";

export function useRoomCourt(
  state: RoomState | null,
  playerId: string,
  connection: RefObject<RoomConnection | null>,
) {
  const pending = state?.scoreAppealCases?.find(({ who }) => who === playerId);
  const match = state?.matchId;
  const latest = useRef(state);
  latest.current = state;
  const send = useCallback(
    (round: number, command: AppealCommand): boolean => {
      const room = latest.current;
      const wire = connection.current;
      if (!room || !wire) return false;
      if (applyRoomAppeal(room, playerId, round, Date.now(), command) === room) return false;
      const ready = room.replayGate?.ready.includes(playerId) === true;
      wire.send({ kind: "review", round, ready, appeal: command });
      return true;
    },
    [connection, playerId],
  );
  useEffect(() => {
    if (!match || !pending) return;
    const delay = Math.max(0, pending.filedAt + courtWaitMs - Date.now());
    const check = window.setTimeout(() => {
      send(pending.round, { match, ticket: pending.ticket, action: "verdict" });
    }, delay + 24);
    return () => {
      window.clearTimeout(check);
    };
  }, [match, pending, send]);
  return send;
}
