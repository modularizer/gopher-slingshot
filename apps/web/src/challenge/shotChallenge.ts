/** A bounded one-shot challenge: only catalog locations and a benchmark score travel in the link. */
import {
  aimScoringRule,
  landingScoringRule,
  longRouteScoringRule,
  routeAimScoringRule,
  type ScoringRule,
} from "@gopher/engine";
import { getTriviaQuestion } from "../places/triviaClues";
import { challengeTriviaByKey, challengeTriviaFor, type ChallengeTrivia } from "./challengeTrivia";
import { parseSharedScore, shareablePlace } from "../recapLink";
import type { ArchivedShot } from "../matchHistory";
import type { RoomPlayer, RoomState } from "../room";
import type { RoomReviewProps } from "../RoomResults";

import {
  decodeChallengeScores,
  encodeChallengeScores,
  shareChallengeName,
  type ChallengeScore,
} from "./challengeScores";

import { validChallengeCostume } from "./challengeCharacters";
import { effectiveCostume } from "../roomCostumes";

import {
  decodeGameCourse,
  encodeGameCourse,
  maxGameQuery,
  type GameChallengeCourse,
} from "./gameChallengeCourse";

import { personalChallengeOrigin, safeCourse } from "./challengeCoursePlaces";
export { personalChallengeOrigin, safeCourse } from "./challengeCoursePlaces";

const ruleCodes = [
  undefined,
  aimScoringRule,
  routeAimScoringRule,
  landingScoringRule,
  longRouteScoringRule,
] as const;

export interface ShotChallenge {
  name: string;
  originId: string;
  targetId: string;
  score: number;
  tolerance: number;
  rule?: ScoringRule | undefined;
  mode: "launch" | "dig";
  originMode?: "fixed" | "personal" | undefined;
  previous?: readonly ChallengeScore[] | undefined;
  costume?: string | undefined;
  substituted: boolean;
  trivia?: ChallengeTrivia | undefined;
  game?: GameChallengeCourse | undefined;
}

function shareableTrivia(mode: string, target: string): ChallengeTrivia | null | undefined {
  if (!getTriviaQuestion(mode, target)) return undefined;
  return challengeTriviaFor(mode, target) ?? null;
}

function challengeOriginFields(origin: string, target: string) {
  const course = safeCourse(origin, target);
  const personal = personalChallengeOrigin(origin);
  return {
    ...course,
    originMode: personal ? ("personal" as const) : ("fixed" as const),
    substituted: course.targetId !== target || (!personal && course.originId !== origin),
  };
}

/** Never include raw bearings, exact personal locations, or a player identifier. */
export function challengeForReview({
  me,
  state,
  origin,
  target,
  revealed,
}: Pick<RoomReviewProps, "me" | "state" | "origin" | "target" | "revealed">):
  ShotChallenge | undefined {
  if (!me || me.spectator || !revealed || revealed.adjusted.status === "no-shot") return;
  const result = state.results.find(({ playerId }) => playerId === me.id);
  if (!result) return;
  return challengeForShot(
    state,
    me,
    origin.id,
    target.id,
    result.score,
    revealed.adjusted.mode === "tunnel" ? "dig" : "launch",
  );
}

/** Offer the last recorded shot alongside the completed game, when a shot was fired. */
export function challengeForFinalShot(
  state: RoomState,
  localId: string,
  shots: readonly ArchivedShot[],
): ShotChallenge | undefined {
  const player = state.players.find(({ id }) => id === localId);
  const shot = shots.find(({ round }) => round === state.rounds);
  if (!player || player.spectator || !shot?.launch) return;
  return challengeForShot(
    state,
    player,
    shot.originId,
    shot.targetId,
    shot.score,
    shot.launch.elevationDeg < 0 ? "dig" : "launch",
  );
}

function challengeForShot(
  state: RoomState,
  player: RoomPlayer,
  origin: string,
  target: string,
  score: number,
  mode: ShotChallenge["mode"],
): ShotChallenge | undefined {
  const trivia = shareableTrivia(state.modeId, target);
  if (trivia === null) return;
  return {
    name: shareChallengeName(player.name),
    ...challengeOriginFields(origin, target),
    score,
    tolerance: state.toleranceDegrees,
    rule: state.scoringRule,
    mode,
    costume: effectiveCostume(player, state.players),
    ...(trivia && { trivia }),
  };
}

export function challengePath(base: string, challenge: ShotChallenge): string {
  const params = new URLSearchParams({
    v: challenge.game ? "2" : "1",
    n: challenge.name,
    o: challenge.originId,
    s: challenge.score.toString(),
    a: challenge.tolerance.toString(),
    r: ruleCodes.indexOf(challenge.rule).toString(),
    m: challenge.mode,
    c: challenge.substituted ? "1" : "0",
  });
  if (challenge.trivia) params.set("q", challenge.trivia.key);
  else params.set("t", challenge.targetId);
  if (challenge.originMode === "personal") params.set("p", "1");
  if (challenge.costume) params.set("k", challenge.costume);
  if (challenge.game) params.set("g", encodeGameCourse(challenge.game));
  const history = challenge.previous?.length
    ? "#scores=" + encodeChallengeScores(challenge.previous)
    : "";
  return base + "challenge?" + params.toString() + history;
}

function boundedNumber(raw: string | null, maximum: number, integer = false): number | undefined {
  if (!raw || !/^\d{1,5}(?:\.\d{1,15})?$/u.test(raw)) return;
  const n = Number(raw);
  return n <= maximum && (!integer || Number.isSafeInteger(n)) ? n : undefined;
}

function isPublicCourse(origin: string, target: string): boolean {
  return origin !== target && shareablePlace(origin) && shareablePlace(target);
}

function readTarget(params: URLSearchParams) {
  const key = params.get("q");
  if (key === null) return { targetId: params.get("t") ?? "" };
  const trivia = challengeTriviaByKey(key);
  if (trivia && !params.has("t")) return { targetId: trivia.targetId, trivia };
  return undefined;
}

function readCourse(params: URLSearchParams) {
  const originId = params.get("o") ?? "";
  const target = readTarget(params);
  if (!target || !isPublicCourse(originId, target.targetId)) return;
  return { originId, ...target };
}

function readBenchmark(params: URLSearchParams) {
  const score = parseSharedScore(params.get("s"));
  const tolerance = boundedNumber(params.get("a"), 5);
  const rule = boundedNumber(params.get("r"), ruleCodes.length - 1, true);
  if (score === undefined || tolerance === undefined || rule === undefined) return;
  const mode = params.get("m");
  if (mode !== "launch" && mode !== "dig") return;
  return { score, tolerance, rule: ruleCodes[rule], mode } satisfies Pick<
    ShotChallenge,
    "score" | "tolerance" | "rule" | "mode"
  >;
}

export function decodeChallenge(params: URLSearchParams, fragment = ""): ShotChallenge | undefined {
  const game = readGameVersion(params);
  if (game === false) return;
  const previous = readPrevious(fragment);
  if (!previous) return;
  const course = readCourse(params);
  if (!course) return;
  const rules = readBenchmark(params);
  if (!rules) return;
  if (game && !matchesGameStart(params, course, rules.mode, game)) return;
  return {
    name: shareChallengeName(params.get("n") ?? ""),
    ...course,
    ...rules,
    substituted: params.get("c") === "1",
    ...readOptions(params, previous),
    ...(game && { game }),
  };
}

function readGameVersion(params: URLSearchParams): GameChallengeCourse | false | undefined {
  const version = params.get("v");
  const length = params.toString().length;
  if (version === "1") return length <= 512 ? undefined : false;
  if (version !== "2" || length > maxGameQuery || params.getAll("g").length !== 1) return false;
  return decodeGameCourse(params.get("g")) ?? false;
}

function matchesGameStart(
  params: URLSearchParams,
  course: NonNullable<ReturnType<typeof readCourse>>,
  mode: ShotChallenge["mode"],
  game: GameChallengeCourse,
): boolean {
  const first = game.rounds[0];
  return (
    !!first &&
    first.originId === course.originId &&
    first.targetId === course.targetId &&
    first.trivia?.key === course.trivia?.key &&
    (first.originMode === "personal") === (params.get("p") === "1") &&
    mode === (game.mode === "dig" ? "dig" : "launch")
  );
}

function readOptions(params: URLSearchParams, previous: readonly ChallengeScore[]) {
  const costume = params.get("k");
  return {
    ...(params.get("p") === "1" && { originMode: "personal" as const }),
    ...(previous.length && { previous }),
    ...(validChallengeCostume(costume) && { costume }),
  };
}

function readPrevious(fragment: string): ChallengeScore[] | undefined {
  if (!fragment.startsWith("#scores=")) return [];
  return decodeChallengeScores(fragment.slice(8));
}

/** The person who shared this copy, while keeping the original benchmark separately. */
export function challengeSender(challenge: ShotChallenge): ChallengeScore {
  return challenge.previous?.at(-1) ?? { name: challenge.name, score: challenge.score };
}
