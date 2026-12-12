/** Identify built-in clues without spelling their answers in share links. */
import { formatSeed } from "../courseSeed";
import { hashSeed } from "../seededRandom";
import { getTriviaQuestion, triviaIds } from "../places/triviaClues";
import { mixedTriviaId, triviaCategories } from "../places/triviaCategories";

export interface ChallengeTrivia {
  key: string;
  question: string;
  targetId: string;
}

function entries(mode: string, ids: readonly string[]): ChallengeTrivia[] {
  return ids.flatMap((targetId) => {
    const question = getTriviaQuestion(mode, targetId);
    if (!question) return [];
    const key = formatSeed(hashSeed("gopher-trivia-challenge-v1:" + mode + ":" + targetId));
    return [{ key, question, targetId }];
  });
}

const modernIds = triviaCategories.find(({ id }) => id === mixedTriviaId)?.ids ?? [];
const modern = new Map(entries(mixedTriviaId, modernIds).map((quiz) => [quiz.targetId, quiz]));
const legacy = new Map(entries("trivia", triviaIds).map((quiz) => [quiz.targetId, quiz]));
const questions = new Map([...modern.values(), ...legacy.values()].map((quiz) => [quiz.key, quiz]));

export function challengeTriviaByKey(key: string): ChallengeTrivia | undefined {
  return questions.get(key);
}

export function challengeTriviaFor(mode: string, target: string): ChallengeTrivia | undefined {
  if (!getTriviaQuestion(mode, target)) return;
  return (mode === "trivia" ? legacy : modern).get(target);
}
