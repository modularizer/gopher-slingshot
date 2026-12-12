/** Derived room presentation data without requiring shot physics. */
import { exactLocalLaunch } from "./privateLaunchResult";
import { resolveOrigin } from "./launchOrigins";
import { roomShotOrigin } from "./roomOrigins";
import type { Place } from "./locations";
import type { RoomPlayer, RoomState } from "./room";

export interface RoomView {
  me: RoomPlayer | undefined;
  target: Place | undefined;
  origin: Place | undefined;
  myShotSent: boolean;
  showResults: boolean;
}
/** The place the current round aims at. */
function roundTarget(state: RoomState): Place | undefined {
  return resolveOrigin(state.targetIds[state.round] ?? "");
}
export function roomView(
  state: RoomState,
  id: string,
  submittedRound: number | null,
  currentOrigin?: string,
): RoomView {
  const me = state.players.find((player) => player.id === id);
  const target = roundTarget(state);
  const booked = exactLocalLaunch(state, id);
  const origin = resolveOrigin(roomShotOrigin(state, booked, currentOrigin));
  return {
    me,
    target,
    origin,
    myShotSent: (me?.submitted ?? false) || submittedRound === state.round,
    showResults: state.phase === "reveal" || state.phase === "complete" || !state.blind,
  };
}
