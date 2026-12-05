/**
 * Daily challenges: `/daily-1`, `/daily-2` and so on. A challenge is a game plus a course seed,
 * both derived from the UTC date and the challenge number, so every player gets the same course
 * with no server. The pool only ever grows at its end, so a day's collections stay put.
 */
import type { Game } from "./games";
import { hashSeed, seededShuffle } from "./seededRandom";

/** Challenges per day: `/daily-1` to `/daily-999`. */
export const maxDailyNumber = 999;

/** Collections a daily challenge draws from. Append only: reordering changes past days. */
const dailyCollections = [
  "world",
  "wonders",
  "cities",
  "usa",
  "stadiums",
  "football",
  "soccer",
  "capitols",
  "parliaments",
  "capitals",
  "mountains",
  "lakes",
  "beaches",
  "vacations",
  "libraries",
  "parks",
  "themeparks",
  "ancient",
  "castles",
  "towers",
  "bridges",
] as const;

/** Every daily challenge plays this many rounds, from the shared city spots. */
const dailyRounds = 5;

export interface DailyChallenge {
  /** UTC day, `YYYY-MM-DD`. */
  date: string;
  /** Which challenge of the day, from 1. */
  number: number;
  game: Game;
  /** Fixes the course: the order of targets and the launch spot of every later round. */
  seed: number;
}

/** The UTC day of an instant, `YYYY-MM-DD`. */
export function utcDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** Whether text is a real calendar day written `YYYY-MM-DD`. */
export function validDate(text: string | null | undefined): text is string {
  if (text === null || text === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const parsed = new Date(text + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && utcDate(parsed) === text;
}

/** A whole challenge number from 1 to `maxDailyNumber`. */
export function validDailyNumber(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= maxDailyNumber;
}

/**
 * The challenge for a day and number. Numbers on one day take different collections until the
 * pool runs out; the course seed differs for every day and number.
 */
export function dailyChallenge(date: string, number: number): DailyChallenge {
  const order = seededShuffle(dailyCollections, hashSeed("gopher-daily-order:" + date));
  const targets = order[(number - 1) % order.length] ?? "world";
  return {
    date,
    number,
    game: { origins: "cities", targets, rounds: dailyRounds },
    seed: hashSeed(`gopher-daily:${date}:${number.toString()}`),
  };
}
