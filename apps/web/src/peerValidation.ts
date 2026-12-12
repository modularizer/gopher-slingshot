/** Strict runtime validation of messages from untrusted peer-to-peer connections. */
import { validPublicShot } from "./publicShotValidation";
import { maximumLongRouteBonus } from "@gopher/engine";
import { validTurnLimit, validTurnDeadline } from "./turnTiming";
import { validResultDelays } from "./resultDelays";
import { isPlaceDisplay } from "./placeDisplay";
import { isRoundGlobeMode } from "./roundGlobeMode";
import { isDifficulty } from "./roomDifficulty";
import { isCompassRules } from "./compassPolicy";
import type { RoomState, ShotCommand } from "./room";
import { validOriginId } from "./launchOrigins";
import { findMode } from "./locations";
import { parsePublicRoom } from "./publicLobby";
import { roomCapacity, validCostume } from "./roomCostumes";
import { validRoomCode } from "./roomRouting";

export type PeerMessage =
  | { kind: "discover"; id: string }
  | { kind: "rename"; id: string; name: string }
  | { kind: "hello"; id: string; name: string; spectator: boolean }
  | { kind: "ready"; id: string; ready: boolean }
  | { kind: "costume"; id: string; costumeId: string }
  | { kind: "preview"; id: string; preferences: string[] }
  | { kind: "leave"; id: string }
  | { kind: "depart"; id: string }
  | { kind: "observer"; id: string; observing: boolean }
  | { kind: "shot"; id: string; round: number; launch: ShotCommand }
  | { kind: "review-ready"; id: string; round: number }
  | { kind: "state"; value: RoomState; provisional?: boolean; sentAt?: number };

export type RecordValue = Record<string, unknown>;
const prefix = "GS1:";
export const isRecord = (value: unknown): value is RecordValue =>
  value !== null && typeof value === "object" && !Array.isArray(value);
export const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z0-9]{8,40}$/i.test(value);
export const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
export const isSafeIndex = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value);
const isSeed = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
function validDirection(value: RecordValue): boolean {
  return (
    isNumber(value.azimuthDeg) && isNumber(value.elevationDeg) && Math.abs(value.elevationDeg) <= 90
  );
}
function validPower(value: RecordValue): boolean {
  return isNumber(value.power) && value.power >= 0 && value.power <= 1;
}
export function validLaunch(value: unknown): value is ShotCommand {
  return (
    isRecord(value) &&
    typeof value.launcherId === "string" &&
    (value.originId === undefined || validOriginId(value.originId)) &&
    validDirection(value) &&
    validPower(value)
  );
}
function validLobbyIdentity(value: RecordValue): boolean {
  return (
    (value.lobbyOpenedAt === undefined || isSafeIndex(value.lobbyOpenedAt)) &&
    (value.lobbyCycle === undefined || isSafeIndex(value.lobbyCycle)) &&
    (value.matchId === undefined ||
      (typeof value.matchId === "string" && value.matchId.length <= 128)) &&
    (value.matchSeed === undefined || isSeed(value.matchSeed))
  );
}
function validIdentity(value: RecordValue): boolean {
  return (
    value.protocol === 1 &&
    validRoomCode(value.code) &&
    isId(value.hostId) &&
    isSafeIndex(value.revision) &&
    (value.matchSerial === undefined || isSafeIndex(value.matchSerial)) &&
    validLobbyIdentity(value) &&
    (value.handoff === undefined || validHandoff(value.handoff))
  );
}
function validHandoff(value: unknown): boolean {
  return (
    isRecord(value) &&
    validRoomCode(value.code) &&
    !parsePublicRoom(value.code) &&
    Array.isArray(value.players) &&
    value.players.length <= roomCapacity &&
    value.players.every(isId)
  );
}
function validPlaces(value: RecordValue): boolean {
  return (
    typeof value.modeId === "string" &&
    findMode(value.modeId) !== undefined &&
    validOriginId(value.originId)
  );
}
function validConfiguration(value: RecordValue): boolean {
  return (
    validPlaces(value) &&
    (value.allowPlayerOrigins === undefined || typeof value.allowPlayerOrigins === "boolean") &&
    (value.compassRules === undefined || isCompassRules(value.compassRules)) &&
    isSafeIndex(value.round) &&
    isSafeIndex(value.rounds) &&
    value.rounds >= 1 &&
    value.rounds <= 10
  );
}
function validReviewIds(value: unknown): boolean {
  return Array.isArray(value) && value.length <= roomCapacity && value.every(isId);
}

function validReplayGate(value: unknown): boolean {
  if (value == null) return true;
  return (
    isRecord(value) &&
    validReviewIds(value.ready) &&
    (value.skip === undefined || validReviewIds(value.skip)) &&
    (value.bypassAt === null || validTurnDeadline(value.bypassAt))
  );
}
/** Optional display settings: absent, or valid. */
function validDisplayRules(value: RecordValue): boolean {
  return (
    (value.difficulty === undefined || isDifficulty(value.difficulty)) &&
    (value.roundGlobeMode === undefined || isRoundGlobeMode(value.roundGlobeMode)) &&
    (value.placeDisplay === undefined || isPlaceDisplay(value.placeDisplay))
  );
}
function validRoundRules(value: RecordValue): boolean {
  return (
    validDisplayRules(value) &&
    (value.resultDelays === undefined || validResultDelays(value.resultDelays)) &&
    (value.turnSeconds === undefined || validTurnLimit(value.turnSeconds)) &&
    (value.turnEndsAt == null || validTurnDeadline(value.turnEndsAt)) &&
    (value.turnTimedOut === undefined || typeof value.turnTimedOut === "boolean")
  );
}
function validGameRules(value: RecordValue): boolean {
  return (
    typeof value.blind === "boolean" &&
    isNumber(value.toleranceDegrees) &&
    value.toleranceDegrees >= 0 &&
    value.toleranceDegrees <= 5 &&
    ["lobby", "aim", "reveal", "complete"].includes(String(value.phase)) &&
    validRoundRules(value) &&
    validReplayGate(value.replayGate) &&
    (value.revealAdvanceAt == null || validTurnDeadline(value.revealAdvanceAt))
  );
}
export function validPreferences(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.length > 0 && value.length <= 20 && value.every(validCostume)
  );
}

function parsePreview(payload: RecordValue): PeerMessage | null {
  return isId(payload.id) && validPreferences(payload.preferences)
    ? { kind: "preview", id: payload.id, preferences: payload.preferences }
    : null;
}

function validParticipantCostume(value: RecordValue): boolean {
  return (
    isNumber(value.total) &&
    (value.costumeId === undefined || validCostume(value.costumeId)) &&
    (value.autoName === undefined || typeof value.autoName === "boolean") &&
    (value.tentativeCostume === undefined || typeof value.tentativeCostume === "boolean") &&
    (value.costumePreferences === undefined || validPreferences(value.costumePreferences))
  );
}

function validParticipantExtras(value: RecordValue): boolean {
  return (
    validParticipantCostume(value) &&
    (value.locationId === undefined || validOriginId(value.locationId)) &&
    (value.requestedName === undefined ||
      (typeof value.requestedName === "string" &&
        value.requestedName.length > 0 &&
        value.requestedName.length <= 50))
  );
}

function validParticipant(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    isId(value.id) &&
    typeof value.name === "string" &&
    value.name.length <= 50 &&
    typeof value.ready === "boolean" &&
    typeof value.spectator === "boolean" &&
    typeof value.watchOnly === "boolean" &&
    typeof value.submitted === "boolean" &&
    validParticipantExtras(value)
  );
}
function validLongRouteBonus(value: unknown): boolean {
  return (
    value === undefined ||
    (isNumber(value) && Number.isInteger(value) && value > 0 && value <= maximumLongRouteBonus)
  );
}
export function validResult(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    isId(value.playerId) &&
    isNumber(value.score) &&
    isNumber(value.rawScore) &&
    validLongRouteBonus(value.longRouteBonus) &&
    validPublicShot(value.publicShot) &&
    validLaunch(value.launch) &&
    typeof value.status === "string"
  );
}
function validRoundOrigins(value: unknown): boolean {
  return (
    value === undefined ||
    (Array.isArray(value) && value.length <= 10 && value.every(validOriginId))
  );
}
function validMatchColorOrder(value: unknown): boolean {
  return (
    value === undefined ||
    (Array.isArray(value) &&
      value.length <= roomCapacity &&
      new Set(value).size === value.length &&
      value.every(isId))
  );
}

function validCollections(value: RecordValue): boolean {
  if (
    !Array.isArray(value.players) ||
    !Array.isArray(value.targetIds) ||
    !Array.isArray(value.results)
  )
    return false;
  return (
    value.players.length <= roomCapacity &&
    value.targetIds.length <= 10 &&
    value.results.length <= roomCapacity &&
    value.players.every(validParticipant) &&
    value.results.every(validResult) &&
    value.targetIds.every((id: unknown) => typeof id === "string") &&
    validRoundOrigins(value.roundOriginIds)
  );
}
function optionalTrue(value: unknown): boolean {
  return value === undefined || value === true;
}
function validState(value: unknown): value is RoomState {
  return (
    isRecord(value) &&
    validIdentity(value) &&
    validConfiguration(value) &&
    validGameRules(value) &&
    validCollections(value) &&
    optionalTrue(value.costumeSharing) &&
    optionalTrue(value.largeRoomNames) &&
    validMatchColorOrder(value.matchColorOrder)
  );
}
function parseHello(payload: RecordValue): PeerMessage | null {
  return isId(payload.id) &&
    typeof payload.name === "string" &&
    payload.name.length > 0 &&
    payload.name.length <= 40 &&
    typeof payload.spectator === "boolean"
    ? {
        kind: "hello",
        id: payload.id,
        name: payload.name,
        spectator: payload.spectator,
      }
    : null;
}
function parseReady(payload: RecordValue): PeerMessage | null {
  return isId(payload.id) && typeof payload.ready === "boolean"
    ? { kind: "ready", id: payload.id, ready: payload.ready }
    : null;
}
function parseShot(payload: RecordValue): PeerMessage | null {
  return isId(payload.id) && isSafeIndex(payload.round) && validLaunch(payload.launch)
    ? {
        kind: "shot",
        id: payload.id,
        round: payload.round,
        launch: payload.launch,
      }
    : null;
}
function parseJson(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
function parseCostume(payload: RecordValue): PeerMessage | null {
  return isId(payload.id) && validCostume(payload.costumeId)
    ? { kind: "costume", id: payload.id, costumeId: payload.costumeId }
    : null;
}

function parseIdentityChange(payload: RecordValue): PeerMessage | null {
  if (!isId(payload.id)) return null;
  if (payload.kind === "discover") return { kind: "discover", id: payload.id };
  const name = payload.name;
  return typeof name === "string" && name.trim().length > 0 && name.length <= 40
    ? { kind: "rename", id: payload.id, name: name.trim() }
    : null;
}

function parseState(payload: RecordValue): PeerMessage | null {
  if (!validState(payload.value)) return null;
  if (payload.sentAt !== undefined && !validTurnDeadline(payload.sentAt)) return null;
  return {
    kind: "state",
    value: payload.value,
    ...(typeof payload.provisional === "boolean" ? { provisional: payload.provisional } : {}),
    ...(validTurnDeadline(payload.sentAt) ? { sentAt: payload.sentAt } : {}),
  };
}

function parseObserver(payload: RecordValue): PeerMessage | null {
  return isId(payload.id) && typeof payload.observing === "boolean"
    ? { kind: "observer", id: payload.id, observing: payload.observing }
    : null;
}

function parseDeparture(payload: RecordValue): PeerMessage | null {
  if (!isId(payload.id)) return null;
  return payload.kind === "depart"
    ? { kind: "depart", id: payload.id }
    : { kind: "leave", id: payload.id };
}

function decodeMemberPayload(payload: RecordValue): PeerMessage | null {
  switch (payload.kind) {
    case "ready":
      return parseReady(payload);
    case "costume":
      return parseCostume(payload);
    case "preview":
      return parsePreview(payload);
    case "observer":
      return parseObserver(payload);
    case "depart":
    case "leave":
      return parseDeparture(payload);
    default:
      return null;
  }
}

function decodePayload(payload: RecordValue): PeerMessage | null {
  switch (payload.kind) {
    case "state":
      return parseState(payload);
    case "discover":
    case "rename":
      return parseIdentityChange(payload);
    case "hello":
      return parseHello(payload);
    case "shot":
      return parseShot(payload);
    case "review-ready":
      return isId(payload.id) && isSafeIndex(payload.round) && payload.round >= 0
        ? { kind: "review-ready", id: payload.id, round: payload.round }
        : null;
    default:
      return decodeMemberPayload(payload);
  }
}

/** Reject all oversized, malformed, obsolete or unsupported protocol envelopes. */
export function decodePeerMessage(text: unknown): PeerMessage | null {
  if (typeof text !== "string" || text.length > 48000 || !text.startsWith(prefix)) return null;
  const payload = parseJson(text.slice(prefix.length));
  if (!isRecord(payload)) return null;
  return decodePayload(payload);
}
