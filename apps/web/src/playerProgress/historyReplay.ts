/** Open a new solo room only when its published seed still reproduces the archived course. */
import { gameOf } from "../games";
import { matchPlan } from "../roomCoursePlan";
import { courseAddress, readRoute } from "../roomRouting";
import { roomWithDraft, writeRoomRules } from "../roomRuleQuery";
import { createRoom, type RoomState } from "../room";
import type { SavedMatch } from "./matchLedger";

const same = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((value, index) => value === b[index]);

function baseCourse(state: RoomState, base: string, seed: number, origin: string): URL {
  if (state.dailyCourse) {
    const { number, date } = state.dailyCourse;
    const params = new URLSearchParams({ date });
    return new URL(base + "daily-" + String(number) + "?" + params.toString(), origin);
  }
  const game = gameOf(state);
  return new URL(courseAddress(base, game, seed), origin);
}

function privateOrigin(value: string): boolean {
  return value.startsWith("geo:");
}

function reproducedPlan(url: URL, base: string, state: RoomState): ReturnType<typeof matchPlan> {
  try {
    const route = readRoute(url, base, () => "HISTORY");
    if (route.screen !== "room" || route.seed !== state.matchSeed || route.seed === undefined)
      return;
    const lobby = roomWithDraft(
      createRoom("HISTORY", "history", "History"),
      route.game,
      route.rules,
    );
    return matchPlan(lobby, route.seed);
  } catch {
    return undefined;
  }
}

function sameOwnOrigins({ shots, localId }: SavedMatch, origins: readonly string[]): boolean {
  return shots.every(
    ({ playerId, launch, round, originId }) =>
      !launch || (playerId ?? localId) !== localId || originId === origins[round - 1],
  );
}

function replayable(state: RoomState): boolean {
  return (
    state.targetIds.length === state.rounds &&
    !privateOrigin(state.originId) &&
    gameOf(state).origins !== "each"
  );
}

export function exactHistoryReplay(
  saved: SavedMatch,
  base: string,
  origin = location.origin,
): string | undefined {
  const { state } = saved;
  const seed = state.matchSeed;
  if (seed === undefined || !replayable(state)) return;
  const url = baseCourse(state, base, seed, origin);
  url.searchParams.set("solo", "1");
  writeRoomRules(url.searchParams, state);
  const plan = reproducedPlan(url, base, state);
  const origins = state.roundOriginIds ?? state.targetIds.map(() => state.originId);
  if (!plan || !same(plan.targetIds, state.targetIds) || !same(plan.originIds, origins)) return;
  if (!sameOwnOrigins(saved, origins)) return;
  return url.pathname + url.search;
}
