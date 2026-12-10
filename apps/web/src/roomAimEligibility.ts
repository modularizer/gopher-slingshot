/** Whether a local player can commit a shot in the current room state. */
import { turnHasEnded } from "./turnTiming";
import type { RoomState } from "./room";
import type { RoomView } from "./roomView";

export function canFireRoom(
  state: RoomState,
  view: RoomView | null,
  submittedRound: number | null,
): boolean {
  return (
    state.phase === "aim" &&
    !turnHasEnded(state.turnEndsAt, Date.now()) &&
    view?.me?.spectator === false &&
    submittedRound !== state.round
  );
}
