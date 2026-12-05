/** One shared countdown starts after players finish their own reviews. */
import type { RoomState } from "./room";
import { resultDelaysFor } from "./resultDelays";
const abandonedReviewMs = 60_000;

export interface ReplayGate {
  ready: string[];
  bypassAt: number | null;
}

function requiredReviewersReady(state: RoomState, ready: readonly string[]): boolean {
  return state.results.every(
    ({ playerId }) =>
      ready.includes(playerId) ||
      state.players.find(({ id }) => id === playerId)?.spectator !== false,
  );
}

function advanceTime(state: RoomState, gate: ReplayGate, now: number): number | null {
  if (!gate.ready.length) return null;
  const expired = gate.bypassAt !== null && now >= gate.bypassAt;
  if (!expired && !requiredReviewersReady(state, gate.ready)) return null;
  const seconds = resultDelaysFor(state).podiumSeconds;
  return state.revealAdvanceAt ?? now + seconds * 1000;
}

export function refreshRoomReview(state: RoomState, now: number): RoomState {
  if (state.phase !== "reveal" || !state.replayGate) return state;
  const revealAdvanceAt = advanceTime(state, state.replayGate, now);
  if (revealAdvanceAt === (state.revealAdvanceAt ?? null)) return state;
  return { ...state, revealAdvanceAt, revision: state.revision + 1 };
}

/** Any player in the room may mark themselves ready to continue; no one player holds the gate. */
function acceptsReview(state: RoomState, playerId: string): boolean {
  return state.players.some((player) => player.id === playerId);
}

function updatedGate(state: RoomState, playerId: string, ready: boolean, now: number): ReplayGate {
  const prior = state.replayGate?.ready ?? [];
  const ids = ready ? [...prior, playerId] : prior.filter((id) => id !== playerId);
  // The first player ready starts the clock after which stragglers are no longer awaited.
  const bypassAt = ids.length ? (state.replayGate?.bypassAt ?? now + abandonedReviewMs) : null;
  return { ready: ids, bypassAt };
}

export function setRoomReviewReady(
  state: RoomState,
  round: number,
  ready: boolean,
  now: number,
  playerId = state.hostId,
): RoomState {
  if (state.phase !== "reveal" || state.round !== round) return state;
  if (!acceptsReview(state, playerId)) return state;
  if (Boolean(state.replayGate?.ready.includes(playerId)) === ready) return state;
  const gate = updatedGate(state, playerId, ready, now);
  return {
    ...state,
    replayGate: gate,
    revealAdvanceAt: advanceTime(state, gate, now),
    revision: state.revision + 1,
  };
}

export function revealRoom(state: RoomState): RoomState {
  return state.phase === "aim"
    ? { ...state, phase: "reveal", revision: state.revision + 1 }
    : state;
}
