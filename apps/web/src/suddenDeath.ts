/** Eligibility is derived only from the ordinary completed room; the shootout cannot write scores. */
import type { ArchivedShot } from "./matchHistory";
import type { PodiumEntrant } from "./gopher/PodiumScene";
import type { RoomState } from "./room";

export interface ShootoutCast {
  runner: PodiumEntrant;
  winner: PodiumEntrant;
}

function archivedRounds(
  archive: readonly ArchivedShot[],
  roundCount: number,
): Map<string, Set<number>> {
  const roundsBySeat = new Map<string, Set<number>>();
  for (const { playerId, round, score } of archive) {
    if (
      !playerId ||
      round < 1 ||
      round > roundCount ||
      !Number.isInteger(round) ||
      !Number.isFinite(score)
    )
      continue;
    const rounds = roundsBySeat.get(playerId) ?? new Set<number>();
    rounds.add(round);
    roundsBySeat.set(playerId, rounds);
  }
  return roundsBySeat;
}

function hasCompleteBoard(
  state: RoomState,
  ranked: readonly PodiumEntrant[],
  archive: readonly ArchivedShot[],
): boolean {
  const seats = state.players.filter(({ spectator, watchOnly }) => !spectator && !watchOnly);
  if (seats.length !== ranked.length || !ranked.every(({ score }) => Number.isFinite(score)))
    return false;
  const totals = new Map(ranked.map(({ id, score }) => [id, score]));
  const submitted = new Set(
    state.results.filter(({ score }) => Number.isFinite(score)).map(({ playerId }) => playerId),
  );
  const roundsBySeat = archivedRounds(archive, state.rounds);
  return seats.every(
    ({ id, total }) =>
      submitted.has(id) &&
      totals.get(id) === total &&
      (state.rounds === 1 || roundsBySeat.get(id)?.size === state.rounds),
  );
}

function readyForShootout(state: RoomState): boolean {
  return state.phase === "complete" && state.round + 1 === state.rounds;
}

export function shootoutCast(
  state: RoomState,
  localId: string | undefined,
  ranked: readonly PodiumEntrant[],
  archive: readonly ArchivedShot[],
): ShootoutCast | undefined {
  if (!readyForShootout(state) || !localId) return;
  const [winner, next] = ranked;
  const runner = ranked.find(({ id }) => id === localId);
  if (
    !winner ||
    !next ||
    !runner ||
    winner.place !== 1 ||
    runner.place <= 1 ||
    winner.score <= next.score
  )
    return;
  return hasCompleteBoard(state, ranked, archive) ? { runner, winner } : undefined;
}
