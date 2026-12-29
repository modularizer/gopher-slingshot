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
import { decodeMigration, type MigrationFrame } from "./roomMigrationWire";
import { validRoomCode } from "./roomRouting";
import { originalSabotages, giftKinds, sabotageKinds } from "./roomSabotage";
import { isPlaceDisplay } from "./placeDisplay";
import { isRoundGlobeMode } from "./roundGlobeMode";
import { validTurnDeadline, validTurnLimit } from "./turnTiming";

/** Messages exchanged between browsers in a room. */
export type RoomMessage =
  | { kind: "events"; events: RoomEvent[] }
  | { kind: "migration"; frame: MigrationFrame }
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

function validAppeal(body: unknown): boolean {
  return (
    isRecord(body) &&
    typeof body.match === "string" &&
    body.match.length > 0 &&
    body.match.length <= 160 &&
    isId(body.ticket) &&
    ["file", "verdict", "withdraw", "again", "proceed", "release"].some(
      (step) => body.action === step,
    ) &&
    (body.evidence === undefined ||
      (body.action === "file" && (body.evidence === "glitch" || body.evidence === "cookie")))
  );
}

function validConsentFlag(consent: unknown, gag: unknown): boolean {
  return consent === undefined || (consent === true && gag === true);
}

function validGagCapabilities(b: RecordValue): boolean {
  if (b.sabotage !== undefined && b.sabotage !== true) return false;
  if (b.prankGifts !== undefined && (b.prankGifts !== true || b.sabotage !== true)) return false;
  if (!validConsentFlag(b.gagConsent, b.gagOGram)) return false;
  return b.gagOGram === undefined || (b.gagOGram === true && b.prankGifts === true);
}

const extraHelloFlags = (b: RecordValue): boolean =>
  sharedAimMarker(b) &&
  (b.scoreAppeals === undefined || b.scoreAppeals === true) &&
  (b.sharedCourt === undefined || (b.sharedCourt === true && b.scoreAppeals === true)) &&
  (b.robinHood === undefined || b.robinHood === true) &&
  validGagCapabilities(b);

function validSabotage(value: unknown, choices: readonly string[]): boolean {
  return (
    isRecord(value) &&
    typeof value.match === "string" &&
    value.match.length > 0 &&
    value.match.length <= 160 &&
    isIndex(value.round) &&
    isId(value.target) &&
    choices.some((item) => item === value.item)
  );
}

function validCourseHash(hash: unknown): hash is string {
  return typeof hash === "string" && /^[0-9a-f]{64}$/u.test(hash);
}
function courseSlug(value: unknown): boolean {
  return typeof value === "string" && /^[a-z][a-z0-9-]{0,39}$/u.test(value);
}
function validCourseMessage(b: RecordValue): boolean {
  const parts = [b.coursePack, b.courseReceipt, b.sealCourse].filter(
    (value) => value !== undefined,
  );
  if (!parts.length) return true;
  if (
    parts.length !== 1 ||
    b.ready ||
    b.tutorial !== undefined ||
    [b.sabotage, b.prankGift, b.gagInvite].some((value) => value !== undefined)
  )
    return false;
  if (b.sealCourse !== undefined) return validCourseHash(b.sealCourse);
  if (b.courseReceipt !== undefined)
    return (
      isRecord(b.courseReceipt) &&
      validCourseHash(b.courseReceipt.hash) &&
      typeof b.courseReceipt.accepted === "boolean"
    );
  return validCourseRequirement(b.coursePack);
}
function validCourseRequirement(value: unknown): boolean {
  return (
    value === null ||
    (isRecord(value) &&
      validCourseHash(value.hash) &&
      courseSlug(value.packId) &&
      courseSlug(value.courseId) &&
      (value.preset === undefined || value.preset === true) &&
      typeof value.title === "string" &&
      value.title.trim().length > 0 &&
      value.title.length <= 120)
  );
}

function validTargetedGag(b: RecordValue): boolean {
  return (
    !b.ready &&
    b.tutorial === undefined &&
    b.sabotage === undefined &&
    b.prankGift === undefined &&
    validSabotage(b.gagInvite, sabotageKinds)
  );
}
function validPrankEnvelope(b: RecordValue): boolean {
  if (b.gagInvite !== undefined) return validTargetedGag(b);
  if (b.sabotage === undefined && b.prankGift === undefined) return true;
  if (b.ready || b.tutorial !== undefined) return false;
  if (b.prankGift === undefined) return validSabotage(b.sabotage, originalSabotages);
  return b.sabotage === undefined && validSabotage(b.prankGift, giftKinds);
}

const bodyChecks: Record<string, (body: RecordValue) => boolean> = {
  hello: (b) =>
    isName(b.name) &&
    typeof b.spectator === "boolean" &&
    optionalTutorial(b.tutorial) &&
    (b.aimScoring === undefined || b.aimScoring === true) &&
    (b.routeScoring === undefined || (b.routeScoring === true && b.aimScoring === true)) &&
    validLandingMarker(b) &&
    extraHelloFlags(b),
  ready: (b) =>
    typeof b.ready === "boolean" &&
    optionalTutorial(b.tutorial) &&
    validPrankEnvelope(b) &&
    validCourseMessage(b),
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
    (b.skip === undefined || typeof b.skip === "boolean") &&
    (b.appeal === undefined || (b.skip === undefined && validAppeal(b.appeal))),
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
  if (payload.kind === "migration") {
    const frame = decodeMigration(payload.frame);
    return frame ? { kind: "migration", frame } : null;
  }
  return payload.kind === "events" ? decodeEvents(payload) : null;
}

export { maxEventsPerMessage };
