/** Leaving a finished recap is local; only the host can reopen a completed room. */
import type { RoomState } from "./room";

export function completedMatchKey(state: RoomState): number {
  return state.matchSerial ?? state.matchSeed ?? 0;
}

export function shouldShowRecap(state: RoomState, dismissed: number | null): boolean {
  return state.phase === "complete" && completedMatchKey(state) !== dismissed;
}

export function waitingInFinishedLobby(state: RoomState | null, dismissed: number | null): boolean {
  return state?.phase === "complete" && completedMatchKey(state) === dismissed;
}

export function canReopenFinishedLobby(state: RoomState | null, localId: string): boolean {
  return (
    state?.phase === "complete" &&
    state.hostId === localId &&
    state.players.some(({ id, spectator }) => id === localId && !spectator)
  );
}

export function displayedRoomPhase(phase: RoomState["phase"], waitingForHost?: boolean) {
  return waitingForHost ? "lobby" : phase;
}

export function showDeviceSetup(blocked: boolean, waitingForHost: boolean): boolean {
  return blocked && !waitingForHost;
}

export function finishedHomeAction(finished: boolean, returnToLobby: () => void) {
  return finished ? returnToLobby : undefined;
}
