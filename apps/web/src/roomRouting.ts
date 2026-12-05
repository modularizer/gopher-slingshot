/** Canonical room paths, compatible with static project subpaths and old invite links. */
import { isCompassCode, type CompassCode } from "./compassPolicy";
import { defaultGame, gamePath, parseGame, withDefaults, type Game } from "./games";
import { validControllerToken } from "./phoneControllerWire";

export type AppRoute =
  | { screen: "room"; code: string; fresh: boolean; game?: Game }
  | { screen: "controller"; code: string; token: string; originSet?: string }
  | { screen: "studio" | "public" | "invalid" };

const roomIdPattern = /^[A-Z0-9][A-Z0-9-]{0,39}$/;
const reserved = new Set(["STUDIO", "PUBLIC"]);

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

function utilityRoute(
  slug: string,
  searchParams: URLSearchParams,
): "studio" | "public" | undefined {
  if (slug === "PUBLIC") return "public";
  if (slug === "STUDIO" || searchParams.get("studio") === "1") return "studio";
  return undefined;
}

/** There is no separate solo game: an old solo link opens a fresh room of one. */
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
interface GameParts {
  origins: string;
  targets: string;
  rounds: number | undefined;
  compass: CompassCode | undefined;
  /** Undefined for a fresh room, which has no room segment. */
  room: string | undefined;
}

/** What sits between the destinations and the room: optional rounds, then an optional compass. */
function optionsOf(middle: readonly string[]) {
  const rounds = roundsSegment(middle[0]);
  const rest = rounds === undefined ? middle : middle.slice(1);
  const word = rest[0]?.toLowerCase();
  const compass = isCompassCode(word) ? word : undefined;
  const clean = rest.length === 0 || (rest.length === 1 && compass !== undefined);
  return clean ? { rounds, compass } : undefined;
}

function gameParts(segment: string): GameParts | undefined {
  const parts = segment.replace(/\/$/, "").split("/");
  if (parts.length < 2 || parts.length > 5) return undefined;
  const options = optionsOf(parts.slice(2, -1));
  if (!options) return undefined;
  const room = parts.length === 2 ? undefined : (parts[parts.length - 1] ?? "").toUpperCase();
  return { origins: parts[0] ?? "", targets: parts[1] ?? "", ...options, room };
}

function gameRoute(segment: string, makeCode: () => string, hash: string): AppRoute | undefined {
  const parts = gameParts(segment);
  const game = parts && parseGame(parts.origins, parts.targets, parts.rounds, parts.compass);
  if (!parts || !game) return undefined;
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
  if (legacySoloLink(slug, searchParams)) return { screen: "room", code: makeCode(), fresh: true };
  const queryRoom = searchParams.get("room")?.trim().toUpperCase();
  const code = queryRoom ?? slug;
  const controller = controllerRoute(code, url.hash);
  if (controller) return controller;
  if (code === "" && queryRoom === undefined)
    return { screen: "room", code: makeCode(), fresh: true };
  return validRoomCode(code) ? { screen: "room", code, fresh: false } : { screen: "invalid" };
}

export function readRoute(url: URL, base: string, makeCode: () => string): AppRoute {
  const { pathname } = url;
  const segment = pathname.startsWith(base) ? pathname.slice(base.length) : pathname.slice(1);
  return (
    gameRoute(segment, makeCode, url.hash) ??
    plainRoute(url, segment.replace(/\/$/, "").toUpperCase(), makeCode)
  );
}
