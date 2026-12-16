/** Portable course data: built-in places and clues, never recorded launch inputs or GPS. */
import type { ArchivedShot } from "../matchHistory";
import { shareablePlace, validSharedScore } from "../recapLink";
import type { RoomState } from "../room";
import { isShotMode, type ShotMode } from "../roomControls";
import { difficultyOf, isDifficulty, type Difficulty } from "../roomDifficulty";
import { effectiveCostume } from "../roomCostumes";
import { getTriviaQuestion } from "../places/triviaClues";
import { shareChallengeName } from "./challengeScores";
import { challengeTriviaByKey, challengeTriviaFor, type ChallengeTrivia } from "./challengeTrivia";
import { personalChallengeOrigin, safeCourse } from "./challengeCoursePlaces";
import type { ShotChallenge } from "./shotChallenge";

export interface ChallengeRound {
  originId: string;
  targetId: string;
  originMode?: "fixed" | "personal" | undefined;
  trivia?: ChallengeTrivia | undefined;
}

export interface GameChallengeCourse {
  rounds: readonly ChallengeRound[];
  difficulty: Difficulty;
  mode: ShotMode;
  compassAllowed?: boolean | undefined;
}

const maxRounds = 10;
export const maxGameQuery = 2400;

export function encodeGameCourse(game: GameChallengeCourse): string {
  const compass = game.compassAllowed === undefined ? "-" : game.compassAllowed ? "1" : "0";
  return [
    game.difficulty,
    game.mode,
    compass,
    ...game.rounds.map((round) =>
      [
        round.originId,
        round.trivia ? "q:" + round.trivia.key : round.targetId,
        round.originMode === "personal" ? "p" : "-",
      ].join(","),
    ),
  ].join("~");
}

function decodeTarget(target: string) {
  if (!target.startsWith("q:")) return shareablePlace(target) ? { targetId: target } : undefined;
  const trivia = challengeTriviaByKey(target.slice(2));
  return trivia && shareablePlace(trivia.targetId)
    ? { targetId: trivia.targetId, trivia }
    : undefined;
}

function decodeRound(token: string): ChallengeRound | undefined {
  const [originId, target, personal, ...rest] = token.split(",");
  if (
    !originId ||
    !target ||
    rest.length ||
    !shareablePlace(originId) ||
    (personal !== "-" && personal !== "p")
  )
    return;
  const place = decodeTarget(target);
  if (!place || originId === place.targetId) return;
  return { originId, ...place, ...(personal === "p" && { originMode: "personal" as const }) };
}

function decodeRounds(tokens: string[]): ChallengeRound[] | undefined {
  if (!tokens.length || tokens.length > maxRounds) return;
  const rounds = tokens.map(decodeRound);
  return rounds.every((round) => round !== undefined) ? rounds : undefined;
}

export function decodeGameCourse(raw: string | null): GameChallengeCourse | undefined {
  if (!raw || raw.length > maxGameQuery) return;
  const [difficulty, mode, compass, ...tokens] = raw.split("~");
  if (
    !isDifficulty(difficulty) ||
    !isShotMode(mode) ||
    (compass !== "-" && compass !== "0" && compass !== "1")
  )
    return;
  const rounds = decodeRounds(tokens);
  if (!rounds) return;
  return { rounds, difficulty, mode, ...(compass !== "-" && { compassAllowed: compass === "1" }) };
}

function portableRound(shot: ArchivedShot, mode: string): ChallengeRound | undefined {
  const { originId, targetId } = shot;
  if (!shareablePlace(targetId)) return;
  const question = getTriviaQuestion(mode, targetId);
  const trivia = question ? challengeTriviaFor(mode, targetId) : undefined;
  if (question && !trivia) return;
  const personal = personalChallengeOrigin(originId);
  if (!personal && (!shareablePlace(originId) || originId === targetId)) return;
  return {
    ...safeCourse(originId, targetId),
    ...(personal && { originMode: "personal" as const }),
    ...(trivia && { trivia }),
  };
}

/** Only a complete, portable course is eligible; never silently change a private/custom target. */
export function gameChallengeFor(
  state: RoomState,
  localId: string,
  shots: readonly ArchivedShot[],
): ShotChallenge | undefined {
  const player = state.players.find(({ id }) => id === localId);
  if (!player || player.spectator || !validSharedScore(player.total)) return;
  const rounds = portableRounds(shots, state.rounds, state.modeId);
  if (!rounds) return;
  const start = rounds[0];
  if (!start) return;
  return {
    ...start,
    name: shareChallengeName(player.name),
    costume: effectiveCostume(player, state.players),
    score: player.total,
    tolerance: state.toleranceDegrees,
    rule: state.scoringRule,
    mode: state.shotMode === "dig" ? "dig" : "launch",
    substituted: false,
    game: {
      rounds,
      difficulty: difficultyOf(state),
      mode: state.shotMode ?? "both",
      compassAllowed: state.compassAllowed,
    },
  };
}

function portableRounds(
  shots: readonly ArchivedShot[],
  count: number,
  mode: string,
): ChallengeRound[] | undefined {
  const byRound = [...shots].sort((a, b) => a.round - b.round);
  if (
    byRound.length !== count ||
    byRound.length > maxRounds ||
    !byRound.every((shot, index) => shot.round === index + 1)
  )
    return;
  const rounds = byRound.map((shot) => portableRound(shot, mode));
  if (!rounds.every((round) => round !== undefined)) return;
  return rounds;
}
