/** Deadline and lobby changes independent of shot physics. */
import type { RoomState } from "./room";
import { turnHasEnded, validTurnLimit, type TurnLimit } from "./turnTiming";
export function configureRoomTurnLimit(state: RoomState, seconds: TurnLimit): RoomState {
  if (state.phase !== "lobby" || !validTurnLimit(seconds) || (state.turnSeconds ?? 0) === seconds)
    return state;
  return { ...state, turnSeconds: seconds, revision: state.revision + 1 };
}
export function expireRoomTurn(state: RoomState, now: number): RoomState {
  return state.phase === "aim" && turnHasEnded(state.turnEndsAt, now)
    ? {
        ...state,
        phase: "reveal",
        turnTimedOut: true,
        revision: state.revision + 1,
      }
    : state;
}
/** Seconds after the first launch before anyone may stop waiting for stragglers. */
export const continueDelayMs = 5000;
/** Early continue is never offered in a timed round: the timer decides when it ends. */
export function canContinueEarly(state: RoomState, now: number): boolean {
  return (
    state.phase === "aim" &&
    !state.turnEndsAt &&
    state.firstShotAt != null &&
    now - state.firstShotAt >= continueDelayMs
  );
}
