/** The legacy mapping from a published seed to a course; shared links and ledgers depend on it. */
import { resolveOrigin, roundOriginIds, sharesOrigin } from "./launchOrigins";
import { eachDestination, findMode } from "./locations";
import type { RoomState } from "./room";
import { eachPlan } from "./roomEach";
import { seededShuffle } from "./seededRandom";

export interface MatchPlan {
  targetIds: string[];
  originIds: string[];
}

export function prepareCourse(state: RoomState): ((seed: number) => MatchPlan) | undefined {
  const pool = findMode(state.modeId)?.ids;
  if (!pool) throw new Error("Invalid location collection");
  const targets = pool.filter((id) => {
    const place = resolveOrigin(id);
    return place ? !sharesOrigin(state.originId, place) : id !== state.originId;
  });
  if (targets.length === 0) return undefined;

  return (seed) => {
    const order = seededShuffle(targets, seed);
    const targetIds = Array.from({ length: state.rounds }, (_, i) => {
      const target = order[i % order.length];
      if (target === undefined) throw new Error("Missing target");
      return target;
    });
    return { targetIds, originIds: roundOriginIds(state.originId, targetIds, seed, pool) };
  };
}

export function matchPlan(state: RoomState, seed: number): MatchPlan | undefined {
  if (eachDestination(state.modeId)) return eachPlan(state);
  return prepareCourse(state)?.(seed);
}
