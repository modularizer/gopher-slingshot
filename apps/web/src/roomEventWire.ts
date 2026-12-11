/** Strict validation of room events and sync messages received from untrusted peers. */
import { aimScoringRule } from "@gopher/engine";
import { isDailyCourseKey } from "./lobbyCourse";
import { isShotMode } from "./roomControls";
import { isDifficulty } from "./roomDifficulty";
import { isCompassRules } from "./compassPolicy";
import { validOriginId } from "./launchOrigins";
import { findMode } from "./locations";
import {
  isId,
  isNumber,
  isRecord,
  isSafeIndex,
  validPreferences,
  validResult,
  type RecordValue,
} from "./peerValidation";
import { validResultDelays } from "./resultDelays";
import { roomCapacity, validCostume } from "./roomCostumes";
import type { RoomEvent, RoomEventBody } from "./roomLog";
import { validRoomCode } from "./roomRouting";
import { isPlaceDisplay } from "./placeDisplay";
import { isRoundGlobeMode } from "./roundGlobeMode";
import { validTurnDeadline, validTurnLimit } from "./turnTiming";

/** Messages exchanged between browsers in a room. */
export type RoomMessage =
  | { kind: "events"; events: RoomEvent[] }
  /** "This is the highest event number I hold from each player": peers reply with what's missing. */
  | { kind: "digest"; have: Record<string, number> };

const prefix = "GS2:";
const maxEventsPerMessage = 40;
/** Longest name the room accepts. */
const maxName = 50;

const isName = (value: unknown): value is string =>
  typeof value === "string" && value.length >= 1 && value.length <= maxName;
const isIndex = (value: unknown): value is number => isSafeIndex(value) && value >= 0;

function validOptionalConfig(body: RecordValue): boolean {
  return (
    (body.dailyCourse == null || isDailyCourseKey(body.dailyCourse)) &&
    (body.difficulty === undefined || isDifficulty(body.difficulty)) &&
    (body.shotMode === undefined || isShotMode(body.shotMode)) &&
    (body.compassAllowed === undefined || typeof body.compassAllowed === "boolean")
  );
}

function validConfig(body: RecordValue): boolean {
  return (
    typeof body.modeId === "string" &&
    findMode(body.modeId) !== undefined &&
    validOriginId(body.originId) &&
    isIndex(body.rounds) &&
    typeof body.blind === "boolean" &&
    isNumber(body.toleranceDegrees) &&
    typeof body.allowPlayerOrigins === "boolean" &&
    isCompassRules(body.compassRules) &&
    validOptionalConfig(body)
  );
}

const optionalTutorial = (value: unknown): boolean =>
  value === undefined || typeof value === "boolean";

const validLandingMarker = (b: RecordValue): boolean =>
  (b.landingScoring === undefined || (b.landingScoring === true && b.routeScoring === true)) &&
  (b.longRouteScoring === undefined || (b.longRouteScoring === true && b.landingScoring === true));

const sharedAimMarker = (b: RecordValue): boolean =>
  b.sharedAim === undefined || b.sharedAim === true;
const optionalClock = (at: unknown): boolean => at === undefined || validTurnDeadline(at);

const bodyChecks: Record<string, (body: RecordValue) => boolean> = {
  hello: (b) =>
    isName(b.name) &&
    typeof b.spectator === "boolean" &&
    optionalTutorial(b.tutorial) &&
    (b.aimScoring === undefined || b.aimScoring === true) &&
    (b.routeScoring === undefined || (b.routeScoring === true && b.aimScoring === true)) &&
    validLandingMarker(b) &&
    sharedAimMarker(b),
  ready: (b) => typeof b.ready === "boolean" && optionalTutorial(b.tutorial),
  costume: (b) => validCostume(b.costumeId),
  location: (b) => validOriginId(b.originId),
  preview: (b) => validPreferences(b.preferences),
  rename: (b) => isName(b.name),
  observer: (b) => typeof b.observing === "boolean",
  config: validConfig,
  "turn-limit": (b) => validTurnLimit(b.seconds),
  "result-delays": (b) => validResultDelays(b.delays),
  "globe-mode": (b) => isRoundGlobeMode(b.mode),
  "place-display": (b) => isPlaceDisplay(b.display),
  start: (b) =>
    isNumber(b.seed) &&
    (b.scoringRule === undefined || b.scoringRule === aimScoringRule) &&
    (b.routeScoring === undefined ||
      (b.routeScoring === true && b.scoringRule === aimScoringRule)) &&
    validLandingMarker(b) &&
    sharedAimMarker(b),
  shot: (b) =>
    isIndex(b.round) && isRecord(b.scored) && validResult(b.scored) && optionalClock(b.roundAt),
  expire: (b) => isIndex(b.round),
  "trivia-replay": (b) => isIndex(b.round) && isIndex(b.replay),
  early: (b) => isIndex(b.round) && optionalClock(b.roundAt),
  review: (b) =>
    isIndex(b.round) &&
    typeof b.ready === "boolean" &&
    (b.skip === undefined || typeof b.skip === "boolean"),
  advance: (b) => isIndex(b.round) && sharedAimMarker(b) && optionalClock(b.aimAt),
  depart: () => true,
  reset: () => true,
  handoff: (b) => validRoomCode(b.code),
};

function validBody(body: unknown): body is RoomEventBody {
  if (!isRecord(body) || typeof body.kind !== "string") return false;
  const check = Object.hasOwn(bodyChecks, body.kind) ? bodyChecks[body.kind] : undefined;
  return check !== undefined && check(body);
}

export function validEvent(value: unknown): value is RoomEvent {
  return (
    isRecord(value) &&
    isIndex(value.lc) &&
    isId(value.peer) &&
    isIndex(value.seq) &&
    value.seq >= 1 &&
    isNumber(value.at) &&
    validBody(value.body)
  );
}

function validDigest(value: unknown): value is Record<string, number> {
  if (!isRecord(value)) return false;
  const entries = Object.entries(value);
  return (
    entries.length <= roomCapacity * 2 && entries.every(([id, seq]) => isId(id) && isIndex(seq))
  );
}

export function encodeRoomMessage(message: RoomMessage): string {
  return prefix + JSON.stringify(message);
}

function parsePayload(text: string): RecordValue | null {
  try {
    const payload: unknown = JSON.parse(text.slice(prefix.length));
    return isRecord(payload) ? payload : null;
  } catch {
    return null;
  }
}

function decodeEvents(payload: RecordValue): RoomMessage | null {
  const { events } = payload;
  if (!Array.isArray(events) || events.length > maxEventsPerMessage) return null;
  return events.every(validEvent) ? { kind: "events", events } : null;
}

/** Reject anything oversized, malformed or from another protocol version. */
export function decodeRoomMessage(text: unknown): RoomMessage | null {
  if (typeof text !== "string" || text.length > 60000 || !text.startsWith(prefix)) return null;
  const payload = parsePayload(text);
  if (!payload) return null;
  if (payload.kind === "digest") {
    return validDigest(payload.have) ? { kind: "digest", have: payload.have } : null;
  }
  return payload.kind === "events" ? decodeEvents(payload) : null;
}

export { maxEventsPerMessage };
