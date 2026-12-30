/** Versioned trivia courses with one map destination per clue. */
import { placesFrom, type PlaceRow } from "./place";
import { capitalTrivia } from "./triviaCapitals";
import { cultureTrivia } from "./triviaCulture";
import { historyTrivia } from "./triviaHistory";
import { landmarkTrivia } from "./triviaLandmarks";
import { natureTrivia } from "./triviaNature";
import { triviaRegions, type TriviaRow } from "./triviaRow";
import { sportsTrivia } from "./triviaSports";
import { expandedTriviaRows } from "./triviaExpansion";

export const mixedTriviaId = "trivia-mixed";

const packs = [
  { id: "trivia-capitals", name: "Capitals", rows: capitalTrivia },
  { id: "trivia-landmarks", name: "Landmarks", rows: landmarkTrivia },
  { id: "trivia-nature", name: "Natural Wonders", rows: natureTrivia },
  { id: "trivia-history", name: "History", rows: historyTrivia },
  { id: "trivia-sports", name: "Sports", rows: sportsTrivia },
  { id: "trivia-culture", name: "Arts & Culture", rows: cultureTrivia },
] as const satisfies readonly { id: string; name: string; rows: readonly TriviaRow[] }[];

function entriesFor(id: string, rows: readonly TriviaRow[]) {
  return rows.map(([slug, name, locale, lat, lon, region, question]) => ({
    place: [id + "-" + slug, name, locale, lat, lon] satisfies PlaceRow,
    region,
    question,
  }));
}

type QuizEntry = ReturnType<typeof entriesFor>[number];

function course(id: string, name: string, entries: readonly QuizEntry[]) {
  return {
    id,
    name,
    ids: entries.map(({ place }) => place[0]),
    groups: triviaRegions.map((region) =>
      entries.filter((entry) => entry.region === region).map(({ place }) => place[0]),
    ),
  };
}

const bundles = packs.map(({ id, name, rows }) => ({
  id,
  name,
  entries: entriesFor(id, [...rows, ...expandedTriviaRows(id)]),
}));
const entries = bundles.flatMap((bundle) => bundle.entries);
export const triviaPlaces = placesFrom(entries.map(({ place }) => place));

export const triviaCategories = [
  course(mixedTriviaId, "Mixed", entries),
  ...bundles.map(({ id, name, entries }) => course(id, name, entries)),
];

export function currentTriviaCategory(id: string) {
  return triviaCategories.find((category) => category.id === id);
}

const questions = new Map(entries.map(({ place, question }) => [place[0], question]));
export function categoryTriviaQuestion(modeId: string, targetId: string): string | undefined {
  return currentTriviaCategory(modeId)?.ids.includes(targetId)
    ? questions.get(targetId)
    : undefined;
}
