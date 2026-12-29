/** One shared countdown starts after players finish their own reviews. */
import type { RoomState } from "./room";
import { expireCourtHolds, hasCourtHold } from "./roomAppeals";
import { podiumHoldSeconds } from "./resultDelays";
const abandonedReviewMs = 60_000;

export interface ReplayGate {
  ready: string[];
  bypassAt: number | null;
  skip?: string[];
}

function requiredReviewersReady(state: RoomState, ready: readonly string[]): boolean {
  return state.results.every(
    ({ playerId }) =>
      ready.includes(playerId) ||
      state.players.find(({ id }) => id === playerId)?.spectator !== false,
  );
}

function advanceTime(state: RoomState, gate: ReplayGate, now: number): number | null {
  if (hasCourtHold(state) || !gate.ready.length) return null;
  const expired = gate.bypassAt !== null && now >= gate.bypassAt;
  if (!expired && !requiredReviewersReady(state, gate.ready)) return null;
  const seconds = podiumHoldSeconds(state);
  return state.revealAdvanceAt ?? Math.max(now, state.courtOffer?.readyAt ?? now) + seconds * 1000;
}

export function refreshRoomReview(state: RoomState, now: number): RoomState {
  const current = expireCourtHolds(state, now);
  if (current.phase !== "reveal") return current;
  if (!current.replayGate) return current;
  const revealAdvanceAt = advanceTime(current, current.replayGate, now);
  if (revealAdvanceAt === (current.revealAdvanceAt ?? null)) return current;
  return { ...current, revealAdvanceAt, revision: current.revision + 1 };
}

/** Any player in the room may mark themselves ready to continue; no one player holds the gate. */
function acceptsReview(state: RoomState, playerId: string): boolean {
  return state.players.some((player) => player.id === playerId);
}

/** Any active player can advance the whole room without waiting for other reviews. */
export function canSkipPodium(state: RoomState): boolean {
  if (hasCourtHold(state)) return false;
  if (state.courtOffer) return state.courtOffer.kind === "proceed";
  const votes = state.replayGate?.skip;
  if (!votes) return false;
  const players = state.players.filter(({ spectator }) => !spectator);
  return players.some(({ id }) => votes.includes(id));
}

function skipVotes(gate: ReplayGate | null | undefined, playerId: string, vote: boolean): string[] {
  const previous = gate?.skip ?? [];
  const votes = previous.filter((id) => id !== playerId);
  if (vote) votes.push(playerId);
  return votes;
}

function updatedGate(
  state: RoomState,
  playerId: string,
  ready: boolean,
  now: number,
  skip: boolean,
): ReplayGate {
  const prior = state.replayGate?.ready ?? [];
  const ids = ready ? [...new Set([...prior, playerId])] : prior.filter((id) => id !== playerId);
  // The first player ready starts the clock after which stragglers are no longer awaited.
  const bypassAt = ids.length ? (state.replayGate?.bypassAt ?? now + abandonedReviewMs) : null;
  return { ready: ids, bypassAt, skip: skipVotes(state.replayGate, playerId, ready && skip) };
}

function reviewChanged(
  gate: ReplayGate | null | undefined,
  playerId: string,
  ready: boolean,
  skip: boolean,
): boolean {
  if (Boolean(gate?.ready.includes(playerId)) !== ready) return true;
  return skip && ready && !gate?.skip?.includes(playerId);
}

export function setRoomReviewReady(
  state: RoomState,
  round: number,
  ready: boolean,
  now: number,
  playerId = state.hostId,
  skip = false,
): RoomState {
  if (state.phase !== "reveal" || state.round !== round) return state;
  if (!acceptsReview(state, playerId)) return state;
  if (hasCourtHold(state) || !state.players.some((p) => p.id === playerId && !p.spectator))
    skip = false;
  if (!reviewChanged(state.replayGate, playerId, ready, skip)) return state;
  const next = updatedGate(state, playerId, ready, now, skip);
  return {
    ...state,
    replayGate: next,
    revealAdvanceAt: advanceTime(state, next, now),
    revision: state.revision + 1,
  };
}

export function revealRoom(state: RoomState): RoomState {
  return state.phase === "aim"
    ? { ...state, phase: "reveal", revision: state.revision + 1 }
    : state;
}
