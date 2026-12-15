/** Compare the player's official final game totals across games with matching rules. */
import type { ArchivedShot } from "../matchHistory";
import { placeDisplayOf } from "../placeDisplay";
import type { RoomState } from "../room";
import { difficultyOf, difficultyRules } from "../roomDifficulty";
import { savedMatchKey, type SavedMatch } from "./matchLedger";

export interface ProgressGame {
  key: string;
  at: number;
  score: number;
}

export interface MatchComparison {
  current: number;
  count: number;
  usual: number | undefined;
  best: number | undefined;
  history: readonly ProgressGame[];
}

function comparisonAids(state: RoomState) {
  const { origin, target } = placeDisplayOf(state);
  const level = difficultyOf(state);
  const compass = state.compassRules ?? difficultyRules(level).compass;
  return [
    state.blind,
    state.compassAllowed !== false && compass.heading,
    state.compassAllowed !== false && compass.map,
    level,
    state.turnSeconds || null,
    origin,
    target,
  ];
}

function comparisonRules(state: RoomState): string {
  return JSON.stringify([
    state.modeId,
    state.rounds,
    state.scoringRule ?? null,
    state.toleranceDegrees,
    state.shotMode ?? "both",
    Boolean(state.dailyCourse),
    state.allowPlayerOrigins ? "personal" : state.originId.startsWith("geo:") ? "private" : "city",
    state.courseRequirement?.hash,
    state.courseRequirement?.courseId,
    ...comparisonAids(state),
  ]);
}

function playedRound(shot: ArchivedShot, localId: string, rounds: number): boolean {
  return (
    (shot.playerId ?? localId) === localId &&
    Number.isInteger(shot.round) &&
    shot.round >= 1 &&
    shot.round <= rounds
  );
}

function playedMatch(shots: readonly ArchivedShot[], localId: string, rounds: number): boolean {
  const own = shots.filter((shot) => playedRound(shot, localId, rounds));
  return new Set(own.map(({ round }) => round)).size === rounds && own.some(({ launch }) => launch);
}

/** Recorded rounds establish eligibility; the official total includes real score adjustments. */
export function comparableMatchTotal(
  state: Pick<RoomState, "phase" | "rounds" | "players">,
  localId: string,
  shots: readonly ArchivedShot[],
): number | undefined {
  if (state.phase !== "complete" || !Number.isInteger(state.rounds) || state.rounds < 1) return;
  if (!playedMatch(shots, localId, state.rounds)) return;
  const score = state.players.find(({ id, spectator }) => id === localId && !spectator)?.total;
  return score !== undefined && Number.isFinite(score) && score >= 0 ? score : undefined;
}

function matchingGames(
  state: RoomState,
  matches: readonly SavedMatch[],
  archived: boolean,
): ProgressGame[] {
  const key = savedMatchKey(state);
  const priorTo = archived
    ? (matches.find((match) => match.key === key)?.at ?? -Infinity)
    : Infinity;
  const rules = comparisonRules(state);
  const comparable = new Map<string, ProgressGame>();
  for (const entry of matches) {
    if (entry.key === key || entry.at >= priorTo) continue;
    if (comparisonRules(entry.state) !== rules) continue;
    const score = comparableMatchTotal(entry.state, entry.localId, entry.shots);
    if (score === undefined) continue;
    comparable.set(entry.key, { key: entry.key, at: entry.at, score });
  }
  return [...comparable.values()];
}

export function compareMatch(
  state: RoomState,
  current: number,
  matches: readonly SavedMatch[],
  archived = false,
): MatchComparison {
  const games = matchingGames(state, matches, archived);
  const scores = games.map(({ score }) => score).sort((a, b) => a - b);
  const lower = scores[Math.floor((scores.length - 1) / 2)];
  const upper = scores[Math.floor(scores.length / 2)];
  return {
    current,
    count: scores.length,
    usual: lower === undefined || upper === undefined ? undefined : (lower + upper) / 2,
    best: scores.at(-1),
    history: games.sort((a, b) => a.at - b.at || a.key.localeCompare(b.key)),
  };
}
