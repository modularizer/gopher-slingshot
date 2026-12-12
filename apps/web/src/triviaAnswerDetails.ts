/** Offline answer context, independent of the scored pin and clue. */
import { resolveCustomTrivia } from "./customPlaces";
import type { Place } from "./locations";
import answerFacts from "./places/triviaAnswerFacts.json";

const facts: Readonly<Record<string, string>> = answerFacts;

export function triviaAnswerFact(target: Place): string | undefined {
  return Object.hasOwn(facts, target.id) ? facts[target.id] : resolveCustomTrivia(target.id)?.fact;
}

function axis(value: number, positive: string, negative: string): string {
  return `${Math.abs(value).toFixed(2)}° ${value < 0 ? negative : positive}`;
}

export function triviaPinCoordinates(target: Place): string {
  return [axis(target.point.latitudeDeg, "N", "S"), axis(target.point.longitudeDeg, "E", "W")].join(
    " · ",
  );
}

export function triviaAnswerNarration(target: Place): string {
  const fact = triviaAnswerFact(target);
  const name = target.name.replaceAll(" / ", ", ");
  return `The answer was ${name}.${fact ? ` ${fact}` : ""}`;
}
