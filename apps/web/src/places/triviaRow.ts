/** One authored geography clue and the point that answers it. */
export const triviaRegions = [
  "africa",
  "south-america",
  "north-america",
  "asia",
  "europe",
  "oceania",
] as const;

export type TriviaRow = readonly [
  slug: string,
  answerName: string,
  locale: string,
  lat: number,
  lon: number,
  region: (typeof triviaRegions)[number],
  question: string,
];
