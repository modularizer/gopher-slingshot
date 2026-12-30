/** Reviewed additional geography clues and stable map pins backed by Wikidata article identifiers. */
import capitals from "./trivia-capitals-expansion.json";
import landmarks from "./trivia-landmarks-expansion.json";
import nature from "./trivia-nature-expansion.json";
import history from "./trivia-history-expansion.json";
import sports from "./trivia-sports-expansion.json";
import culture from "./trivia-culture-expansion.json";
import { triviaRegions, type TriviaRow } from "./triviaRow";

const data = [
  { id: "trivia-capitals", entries: capitals },
  { id: "trivia-landmarks", entries: landmarks },
  { id: "trivia-nature", entries: nature },
  { id: "trivia-history", entries: history },
  { id: "trivia-sports", entries: sports },
  { id: "trivia-culture", entries: culture },
] as const;

function regionFor(value: string): TriviaRow[5] {
  const region = triviaRegions.find((region) => region === value);
  if (!region) throw new Error("Unknown trivia region: " + value);
  return region;
}

export function expandedTriviaRows(id: string): TriviaRow[] {
  const pack = data.find((pack) => pack.id === id);
  return (
    pack?.entries.map(({ slug, name, locale, lat, lon, region, question }): TriviaRow => [
      slug,
      name,
      locale,
      lat,
      lon,
      regionFor(region),
      question,
    ]) ?? []
  );
}

/** Source article and stable geographic entity, indexed by the exact destination ID. */
export const triviaExpansionSources = new Map(
  data.flatMap(({ id, entries }) =>
    entries.map(({ slug, qid, article }) => [id + "-" + slug, { qid, article }] as const),
  ),
);
