/** Detect official score changes without replacing a saved match’s original finish time. */
import type { RoomState } from "./room";

/** Recap and local archive must stay current when official points are adjusted after finishing. */
export function sameFinalMatchScores(
  before: Pick<RoomState, "players" | "scoreAppealCount">,
  after: Pick<RoomState, "players" | "scoreAppealCount">,
): boolean {
  if ((before.scoreAppealCount ?? 0) !== (after.scoreAppealCount ?? 0)) return false;
  const prior = new Map(before.players.map(({ id, total }) => [id, total]));
  return (
    after.players.length === prior.size &&
    after.players.every(({ id, total }) => prior.get(id) === total)
  );
}

/** Keep later reveals, but allow an official score adjustment on the current round. */
export function keepSavedReveal(before: RoomState, after: RoomState): boolean {
  return (
    before.round > after.round ||
    (before.round === after.round && sameFinalMatchScores(before, after))
  );
}
