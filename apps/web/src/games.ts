/**
 * A game is where shots start, what they aim at and how many rounds, and lives in the address as
 * `/<origins>/<destinations>/<rounds>/<room>`: `/me/stadiums/5/ROOM` shoots from each player's
 * own location at stadiums for five rounds. An origins or destinations segment is either a name
 * or a base64url blob of custom places (see `customPlaces.ts`). A game is derived from the
 * room's ordinary settings. A difficulty segment can follow the rounds.
 */
import type { CompassCode, CompassRules } from "./compassPolicy";
import {
  defaultDifficulty,
  difficultyOf,
  difficultyRules,
  parseDifficulty,
  type Difficulty,
} from "./roomDifficulty";
import { customDestinationPrefix, customOriginSetPrefix, decodeCustomPlaces } from "./customPlaces";
import { controlSegment, type RoomControls } from "./roomControls";
import { citiesMixId, worldMixId } from "./places/worldMix";
import { featuredOrigins } from "./featuredOrigins";
import { eachDestination, eachModeId, modes, places } from "./locations";

/** Where shots start: each player's own place, a rotating set of city spots, or everyone's. */
export const originSets = [
  { id: "me", name: "Your location" },
  { id: "cities", name: "City spots" },
  { id: "each", name: "Everyone's locations" },
] as const;

export type OriginSetId = (typeof originSets)[number]["id"];

/** What shots aim at: any bundled location collection. */
export const targetSets = modes.map(({ id, name }) => ({
  id,
  name: id === "world" || id === "cities" ? name + " (classic)" : name,
}));
export const currentWorldTargets = worldMixId;
export const currentCityTargets = citiesMixId;
/** The single destinations an `each` game can aim at: any one bundled place. */
export const destinations = places.map(({ id, name }) => ({ id, name }));
/** The first destination offered when a room switches to an `each` game. */
export const defaultDestination = destinations[0]?.id ?? "nyc";

export interface Game extends RoomControls {
  /** A named origin set, or the blob of a custom list of places. */
  origins: string;
  /** A named collection (or, for `each`, one place), or the blob of a custom list of places. */
  targets: string;
  /** Rounds, 1 to 10; absent when the game decides (everyone's locations, or the room's own). */
  rounds?: number;
  /** Room-wide aiming aids preset. */
  difficulty?: Difficulty;
  /** Old links are supported; new routes and room state use difficulty instead. */
  compass?: CompassCode;
}

function namedDifficulty(game: Game): Difficulty | undefined {
  return game.difficulty ?? parseDifficulty(game.compass);
}

export const defaultGame: Game = { origins: "me", targets: "world" };

/** Rounds a room plays unless the address or the host says otherwise. */
export const defaultRounds = 5;

/** The game with every omitted part filled in: default rounds, except where the game sets them. */
export function withDefaults(game: Game): Game {
  const rounds = game.origins === "each" ? game.rounds : (game.rounds ?? defaultRounds);
  return {
    ...game,
    ...(rounds !== undefined && { rounds }),
    difficulty: namedDifficulty(game) ?? defaultDifficulty,
  };
}

export const minRounds = 1;
export const maxRounds = 10;

export function isOriginSet(value: unknown): value is OriginSetId {
  return originSets.some(({ id }) => id === value);
}

/** A whole number of rounds in range. */
export function validRounds(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= minRounds && Number(value) <= maxRounds;
}

/** Whether a segment is a blob of custom places rather than a name. */
export function isCustomSegment(segment: string): boolean {
  return decodeCustomPlaces(segment) !== undefined;
}

function knownTargets(origins: string, targets: string): boolean {
  if (origins === "each") return destinations.some(({ id }) => id === targets);
  return targetSets.some(({ id }) => id === targets) || isCustomSegment(targets);
}

/** The origins segment as a game stores it: a set name in lower case, or a blob verbatim. */
function originSegment(origins: string): string | undefined {
  const lower = origins.toLowerCase();
  if (isOriginSet(lower)) return lower;
  return isCustomSegment(origins) ? origins : undefined;
}

/** The destinations segment as a game stores it. */
function targetSegment(targets: string): string {
  return isCustomSegment(targets) ? targets : targets.toLowerCase();
}

/** The game named by address segments (names in any case; blobs verbatim), or undefined. */
export function parseGame(
  origins: string,
  targets: string,
  rounds?: number,
  preset?: Difficulty | CompassCode,
): Game | undefined {
  const origin = originSegment(origins);
  const target = targetSegment(targets);
  if (origin === undefined || !knownTargets(origin, target)) return undefined;
  if (rounds !== undefined && !validRounds(rounds)) return undefined;
  const difficulty = parseDifficulty(preset);
  return {
    origins: origin,
    targets: target,
    ...(rounds !== undefined && origin !== "each" && { rounds }),
    ...(difficulty !== undefined && { difficulty }),
  };
}

/** `me/stadiums/5`: the address segments for a game. */
export function gamePath(game: Game): string {
  return [game.origins, game.targets, game.rounds, controlSegment(namedDifficulty(game), game)]
    .filter((part) => part !== undefined)
    .join("/");
}

export interface GameSettings extends RoomControls {
  modeId: string;
  originId: string;
  allowPlayerOrigins: boolean;
  rounds?: number;
  compassRules?: CompassRules;
  difficulty?: Difficulty;
}

interface RoomGameFields extends RoomControls {
  modeId: string;
  originId?: string | undefined;
  allowPlayerOrigins?: boolean | undefined;
  rounds?: number | undefined;
  difficulty?: Difficulty | undefined;
  compassRules?: CompassRules | undefined;
}

function controlsOf(controls: RoomControls): RoomControls {
  return {
    ...(controls.shotMode && controls.shotMode !== "both" && { shotMode: controls.shotMode }),
    ...(controls.compassAllowed !== undefined && { compassAllowed: controls.compassAllowed }),
  };
}

function originsOf(room: RoomGameFields): string {
  if (room.originId?.startsWith(customOriginSetPrefix)) {
    return room.originId.slice(customOriginSetPrefix.length);
  }
  return room.allowPlayerOrigins === true ? "me" : "cities";
}

/** The game a room is currently playing. */
export function gameOf(room: RoomGameFields): Game {
  const difficulty = difficultyOf(room);
  const single = eachDestination(room.modeId);
  const controls = controlsOf(room);
  if (single) return { origins: "each", targets: single, difficulty, ...controls };
  const targets = room.modeId.startsWith(customDestinationPrefix)
    ? room.modeId.slice(customDestinationPrefix.length)
    : room.modeId;
  const game: Game = { origins: originsOf(room), targets, difficulty, ...controls };
  return room.rounds === undefined ? game : { ...game, rounds: room.rounds };
}

/**
 * The room settings that realise a game. The shared origin only matters for shared-origin games
 * (and as the fallback for players with no location), so a usable current one is kept.
 */
export function settingsFor(game: Game, currentOriginId: string): GameSettings {
  const featured = featuredOrigins();
  const custom = isOriginSet(game.origins) ? undefined : customOriginSetPrefix + game.origins;
  const keep = featured.some(({ id }) => id === currentOriginId);
  const difficulty = namedDifficulty(game);
  const modeId =
    game.origins === "each"
      ? eachModeId(game.targets)
      : isCustomSegment(game.targets)
        ? customDestinationPrefix + game.targets
        : game.targets;
  return {
    modeId,
    ...controlsOf(game),
    allowPlayerOrigins: game.origins === "me",
    originId: custom ?? (keep ? currentOriginId : (featured[0]?.id ?? currentOriginId)),
    ...(game.rounds !== undefined && { rounds: game.rounds }),
    ...(difficulty !== undefined && {
      difficulty,
      compassRules: difficultyRules(difficulty).compass,
    }),
  };
}

/** Readable name, for headings and the lobby. */
export function gameName(game: Game): string {
  const from = originSets.find(({ id }) => id === game.origins)?.name ?? "Custom places";
  const to =
    [...targetSets, ...destinations].find(({ id }) => id === game.targets)?.name ?? "Custom places";
  return `${from} → ${to}`;
}
