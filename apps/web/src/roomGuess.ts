/**
 * What a broken room link still tells us. A link like `/me/stadiums/7/hc/bad_code!` has a room
 * code that cannot be used, but the settings in front of it are fine, so the builder opens with
 * them filled in instead of making the person choose again.
 */
import { parseDifficulty } from "./roomDifficulty";
import { formatSeed, parseSeed, seedParam } from "./courseSeed";
import {
  destinations,
  isCustomSegment,
  isOriginSet,
  targetSets,
  validRounds,
  type Game,
} from "./games";
import { targetsFor } from "./GameStrips";
import { parsePublicRoom, plainRoomCode, type PublicRules } from "./publicLobby";

import { readRoomRules, type RoomRuleDraft } from "./roomRuleQuery";

export type RoomVisibility = "private" | "public" | "solo";

/** Builder settings read from a link; every field is only present when the link named it. */
export interface RoomGuess {
  game: Game;
  visibility?: RoomVisibility;
  players?: PublicRules;
  /** The seed as typed in the builder: lower-case hex. */
  seed?: string;
  rules?: RoomRuleDraft;
}

function isTarget(lower: string): boolean {
  return targetSets.some(({ id }) => id === lower) || destinations.some(({ id }) => id === lower);
}

interface Found {
  origins?: string;
  targets?: string;
  rounds?: number;
  difficulty?: Game["difficulty"];
  visibility?: RoomVisibility;
  players?: PublicRules;
}
interface Segment {
  text: string;
  lower: string;
  index: number;
  last: boolean;
}
/** Each reader takes the segment if it is its kind of setting, and says whether it did. */
type Reader = (segment: Segment, found: Found) => boolean;

const readOrigins: Reader = ({ text, lower, index }, found) => {
  if (found.origins !== undefined) return false;
  if (isOriginSet(lower)) found.origins = lower;
  else if (index === 0 && isCustomSegment(text)) found.origins = text;
  else return false;
  return true;
};
const readDifficulty: Reader = ({ lower }, found) => {
  const difficulty = parseDifficulty(lower);
  if (!difficulty) return false;
  found.difficulty = difficulty;
  return true;
};
// The last segment is the room, so a code made of digits is not a number of rounds.
const readRounds: Reader = ({ lower, last }, found) => {
  if (last || !/^\d{1,2}$/.test(lower) || !validRounds(Number(lower))) return false;
  found.rounds ??= Number(lower);
  return true;
};
const readSolo: Reader = ({ lower }, found) => {
  if (lower !== "solo") return false;
  found.visibility = "solo";
  return true;
};
const readTargets: Reader = ({ text, lower, index }, found) => {
  if (found.targets !== undefined) return false;
  if (isTarget(lower)) found.targets = lower;
  else if (index === 1 && isCustomSegment(text)) found.targets = text;
  else return false;
  return true;
};
const readPublic: Reader = ({ text }, found) => {
  const players = parsePublicRoom(plainRoomCode(text.toUpperCase()));
  if (!players) return false;
  found.visibility = "public";
  found.players = players;
  return true;
};
const readers: readonly Reader[] = [
  readOrigins,
  readDifficulty,
  readRounds,
  readSolo,
  readTargets,
  readPublic,
];

function readPath(url: URL, base: string): Found {
  const path = url.pathname.startsWith(base) ? url.pathname.slice(base.length) : url.pathname;
  const parts = path.split("/").filter((part) => part !== "");
  const found: Found = {};
  parts.forEach((text, index) => {
    const segment = { text, lower: text.toLowerCase(), index, last: index === parts.length - 1 };
    readers.some((read) => read(segment, found));
  });
  const difficulty = parseDifficulty(url.searchParams.get("difficulty")?.toLowerCase());
  if (difficulty !== undefined) found.difficulty ??= difficulty;
  if (url.searchParams.get("solo") === "1") found.visibility = "solo";
  return found;
}

function gameOf(found: Found): Game {
  const origins = found.origins ?? "me";
  return {
    origins,
    targets: targetsFor(origins, found.targets ?? "world"),
    ...(found.rounds !== undefined && origins !== "each" && { rounds: found.rounds }),
    ...(found.difficulty !== undefined && { difficulty: found.difficulty }),
  };
}

/** The settings a link names, or undefined when it names none (so the builder keeps its defaults). */
export function guessRoom(url: URL, base: string): RoomGuess | undefined {
  const found = readPath(url, base);
  const seed = parseSeed(url.searchParams.get(seedParam));
  const rules = found.visibility === "public" ? undefined : readRoomRules(url.searchParams);
  if (Object.keys(found).length === 0 && seed === undefined && rules === undefined)
    return undefined;
  return {
    game: gameOf(found),
    ...(found.visibility && { visibility: found.visibility }),
    ...(found.players && { players: found.players }),
    ...(seed !== undefined && { seed: formatSeed(seed) }),
    ...(rules !== undefined && { rules }),
  };
}
