/** Canonical room paths, compatible with static project subpaths and old invite links. */
import { defaultDifficulty, type Difficulty } from "./roomDifficulty";
import { controlSegment, parseControlSegment, type RoomControls } from "./roomControls";
import { formatSeed, parseSeed, seedParam } from "./courseSeed";
import { dailyChallenge, utcDate, validDailyNumber, validDate } from "./dailyChallenge";
import { defaultGame, gamePath, parseGame, withDefaults, type Game } from "./games";
import { validControllerToken } from "./phoneControllerWire";
import { parsePublicRoom } from "./publicLobby";
import { readRoomRules, writeRoomRules, type RoomRuleDraft } from "./roomRuleQuery";
import { decodeChallenge, type ShotChallenge } from "./challenge/shotChallenge";
import { decodeRecap, type Recap } from "./recapLink";

export type AppRoute =
  | {
      screen: "room";
      code: string;
      fresh: boolean;
      game?: Game;
      rules?: RoomRuleDraft;
      /** Course seed from `?seed=`, or the daily challenge's; the host's first match uses it. */
      seed?: number;
      /** `?solo=1`: nothing connects to MQTT or WebRTC; the room is this browser alone. */
      solo?: true;
      /** Set by `/daily` and `/daily-<n>`. */
      daily?: { date: string; number: number };
    }
  | { screen: "controller"; code: string; token: string; originSet?: string }
  | { screen: "recap"; recap: Recap }
  | { screen: "challenge"; challenge: ShotChallenge | undefined }
  | { screen: "home" | "studio" | "public" | "invalid" | "guide" | "telemetry" };

const roomIdPattern = /^[A-Z0-9][A-Z0-9-]{0,39}$/;
const reserved = new Set(["STUDIO", "PUBLIC", "RECAP", "DAILY", "TELEMETRY"]);

export function validRoomCode(value: unknown): value is string {
  return typeof value === "string" && roomIdPattern.test(value) && !reserved.has(value);
}

/** `base/<origins>/<targets>/<room>` for a known game, or the plain `base/<room>` link. */
export function roomPath(base: string, code: string, game?: Game): string {
  return base + (game ? gamePath(game) + "/" : "") + code;
}

/**
 * The address a room is shown at: always the full game path, with defaults filled in for whatever
 * the link left out. A bare `/<room>` therefore redirects to `/me/world/5/<room>`.
 */
export function roomAddress(base: string, code: string, game?: Game): string {
  return roomPath(base, code, withDefaults(game ?? defaultGame));
}

/**
 * A link to one specific course: `base/<origins>/<destinations>?rounds=5&difficulty=easy&seed=<hex>`
 * opens a fresh room for that game whose first match is the seeded course. Rounds and difficulty ride
 * in the query because a fresh room's address has no room segment to anchor them in the path.
 */
export function courseAddress(base: string, game: Game, seed: number): string {
  const { origins, targets, rounds, difficulty } = withDefaults(game);
  const params = new URLSearchParams();
  if (rounds !== undefined) params.set("rounds", rounds.toString());
  params.set("difficulty", controlSegment(difficulty, game) ?? defaultDifficulty);
  params.set(seedParam, formatSeed(seed));
  return `${base}${origins}/${targets}?${params.toString()}`;
}

/** The `?seed=` and `?solo=1` parts of a room address, or nothing when neither is set. */
export function roomQuery({
  seed,
  solo,
  rules,
}: {
  seed?: number | undefined;
  solo?: boolean;
  rules?: RoomRuleDraft | undefined;
}): string {
  const params = new URLSearchParams();
  if (solo === true) params.set("solo", "1");
  if (seed !== undefined) params.set(seedParam, formatSeed(seed));
  writeRoomRules(params, rules);
  return params.size > 0 ? "?" + params.toString() : "";
}

function utilityRoute(
  slug: string,
  searchParams: URLSearchParams,
): "studio" | "public" | "guide" | "telemetry" | undefined {
  if (searchParams.get("guide") === "1") return "guide";
  if (slug === "PUBLIC") return "public";
  if (slug === "TELEMETRY") return "telemetry";
  if (slug === "STUDIO" || searchParams.get("studio") === "1") return "studio";
  return undefined;
}

/** `/solo` and `?solo=1` open a fresh room that never touches the network. */
function legacySoloLink(slug: string, searchParams: URLSearchParams): boolean {
  return slug === "SOLO" || searchParams.get("solo") === "1";
}

function controllerRoute(code: string, hash: string, originSet?: string): AppRoute | undefined {
  const token = new URLSearchParams(hash.slice(1)).get("controller");
  if (token === null) return;
  return validRoomCode(code) && validControllerToken(token)
    ? { screen: "controller", code, token, ...(originSet && { originSet }) }
    : { screen: "invalid" };
}

/** Rounds as an address segment: one or two digits, 1 to 10. */
function roundsSegment(segment: string | undefined): number | undefined {
  return segment !== undefined && /^\d{1,2}$/.test(segment) ? Number(segment) : undefined;
}

/**
 * `/<origins>/<destinations>[/<rounds>]/<room>`, or `/<origins>/<destinations>` for a fresh room.
 * The last of three segments is always the room, so an all-digit room code still works.
 */
interface GameParts extends RoomControls {
  origins: string;
  targets: string;
  rounds: number | undefined;
  difficulty: Difficulty | undefined;
  /** Undefined for a fresh room, which has no room segment. */
  room: string | undefined;
}

/** What sits between the destinations and the room: optional rounds, then an optional difficulty (or legacy compass code). */
function optionsOf(middle: readonly string[]) {
  const rounds = roundsSegment(middle[0]);
  const rest = rounds === undefined ? middle : middle.slice(1);
  const word = rest[0]?.toLowerCase();
  const controls = parseControlSegment(word);
  const clean = rest.length === 0 || (rest.length === 1 && controls !== undefined);
  return clean ? { rounds, difficulty: controls?.difficulty, ...controls } : undefined;
}

function gameParts(segment: string): GameParts | undefined {
  const parts = segment.replace(/\/$/, "").split("/");
  if (parts.length < 2 || parts.length > 5) return undefined;
  const options = optionsOf(parts.slice(2, -1));
  if (!options) return undefined;
  const room = parts.length === 2 ? undefined : (parts[parts.length - 1] ?? "").toUpperCase();
  return { origins: parts[0] ?? "", targets: parts[1] ?? "", ...options, room };
}

/** A fresh room has no room segment, so it takes rounds and difficulty from the query instead. */
function freshOptions(parts: GameParts, searchParams: URLSearchParams) {
  if (parts.room !== undefined) return parts;
  const query = parseControlSegment(
    searchParams.get("difficulty")?.toLowerCase() ?? searchParams.get("compass")?.toLowerCase(),
  );
  return {
    ...parts,
    rounds: parts.rounds ?? roundsSegment(searchParams.get("rounds") ?? undefined),
    ...query,
    difficulty: parts.difficulty ?? query?.difficulty,
  };
}

function gameRoute(segment: string, makeCode: () => string, url: URL): AppRoute | undefined {
  const { hash, searchParams } = url;
  const found = gameParts(segment);
  const parts = found && freshOptions(found, searchParams);
  const parsed = parts && parseGame(parts.origins, parts.targets, parts.rounds, parts.difficulty);
  if (!parts || !parsed) return undefined;
  const game = {
    ...parsed,
    ...(parts.shotMode && { shotMode: parts.shotMode }),
    ...(parts.compassAllowed !== undefined && { compassAllowed: parts.compassAllowed }),
  };
  if (parts.room === undefined) return { screen: "room", code: makeCode(), fresh: true, game };
  const controller = controllerRoute(parts.room, hash, game.origins);
  if (controller) return controller;
  return validRoomCode(parts.room)
    ? { screen: "room", code: parts.room, fresh: false, game }
    : { screen: "invalid" };
}

/** A single-segment (or `?room=`) link: a utility page, an old solo link, a phone token or a room. */
function plainRoute(url: URL, slug: string, makeCode: () => string): AppRoute {
  const { searchParams } = url;
  const utility = utilityRoute(slug, searchParams);
  if (utility) return { screen: utility };
  if (legacySoloLink(slug, searchParams)) {
    return { screen: "room", code: makeCode(), fresh: true, solo: true };
  }
  const queryRoom = searchParams.get("room")?.trim().toUpperCase();
  const code = queryRoom ?? slug;
  const controller = controllerRoute(code, url.hash);
  if (controller) return controller;
  if (code === "" && queryRoom === undefined) return { screen: "home" };
  return validRoomCode(code) ? { screen: "room", code, fresh: false } : { screen: "invalid" };
}

/** `/recap?...` shows a shared results recap carried entirely in its query. */
function recapRoute(segment: string, searchParams: URLSearchParams): AppRoute | undefined {
  if (segment.replace(/\/$/, "").toLowerCase() !== "recap") return undefined;
  const recap = decodeRecap(searchParams);
  return recap ? { screen: "recap", recap } : { screen: "invalid" };
}

const dailyPattern = /^daily(?:-(\d+))?$/i;

function challengeRoute(segment: string, url: URL): AppRoute | undefined {
  if (segment.replace(/\/$/u, "").toLowerCase() !== "challenge") return undefined;
  return { screen: "challenge", challenge: decodeChallenge(url.searchParams, url.hash) };
}

/** `/daily` is `/daily-1`; `?date=YYYY-MM-DD` opens another UTC day's challenge. */
function dailyRoute(
  segment: string,
  searchParams: URLSearchParams,
  makeCode: () => string,
  now: Date,
): AppRoute | undefined {
  const match = dailyPattern.exec(segment.replace(/\/$/, ""));
  if (!match) return undefined;
  const number = match[1] === undefined ? 1 : Number(match[1]);
  const queryDate = searchParams.get("date");
  const date = queryDate === null ? utcDate(now) : queryDate;
  if (!validDailyNumber(number) || !validDate(date)) return { screen: "invalid" };
  const { game, seed } = dailyChallenge(date, number);
  return { screen: "room", code: makeCode(), fresh: true, game, seed, daily: { date, number } };
}

/** The course seed and solo flag any room address may carry. */
function withFlags(route: AppRoute, searchParams: URLSearchParams): AppRoute {
  if (route.screen !== "room") return route;
  const solo = searchParams.get("solo") === "1";
  if (solo && parsePublicRoom(route.code)) return { screen: "invalid" };
  const seed = route.seed ?? parseSeed(searchParams.get(seedParam));
  const rules = parsePublicRoom(route.code) ? undefined : readRoomRules(searchParams);
  return {
    ...route,
    ...(seed !== undefined && { seed }),
    ...(solo && { solo: true as const }),
    ...(rules && { rules }),
  };
}

export function readRoute(
  url: URL,
  base: string,
  makeCode: () => string,
  now: Date = new Date(),
): AppRoute {
  const { pathname } = url;
  const segment = pathname.startsWith(base) ? pathname.slice(base.length) : pathname.slice(1);
  const route =
    challengeRoute(segment, url) ??
    recapRoute(segment, url.searchParams) ??
    dailyRoute(segment, url.searchParams, makeCode, now) ??
    gameRoute(segment, makeCode, url) ??
    plainRoute(url, segment.replace(/\/$/, "").toUpperCase(), makeCode);
  return withFlags(route, url.searchParams);
}

/**
 * The address to open when a full link was typed or pasted where a room code goes, else undefined.
 * Only `http` and `https` links qualify, so `javascript:` and `data:` text is never navigated to.
 */
export function pastedLink(text: string): string | undefined {
  const trimmed = text.trim();
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  try {
    return new URL(trimmed).href;
  } catch {
    return undefined;
  }
}
