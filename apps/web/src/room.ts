/** Pure casual room state; transport and React independent. */
import type { CompassRules } from "./compassPolicy";
import {
  defaultDifficulty,
  difficultyOf,
  difficultyRules,
  difficultyWithLegacy,
  type Difficulty,
} from "./roomDifficulty";
import { turnDeadline, type TurnLimit } from "./turnTiming";
import type { RoomResultSettings } from "./resultDelays";
import type { DailyCourseKey } from "./lobbyCourse";
import type { ReplayGate } from "./roomReview";
export { revealRoom } from "./roomReview";
import { expireRoomTurn } from "./roomTurn";
import { admitsGuest, parsePublicRoom } from "./publicLobby";
import { defaultRounds, validRounds } from "./games";
import { eachDestination, findMode } from "./locations";
import { eachPlan } from "./roomEach";
import type { PlaceDisplay } from "./placeDisplay";
import { seededShuffle } from "./seededRandom";
import { allowedRoomOrigin, resolveOrigin, roundOriginIds, sharesOrigin } from "./launchOrigins";
import {
  canShareCostumes,
  fillCostumes,
  releaseDuplicates,
  releaseMatchAssignments,
  validCostume,
} from "./roomCostumes";
export { canContinueEarly, configureRoomTurnLimit, expireRoomTurn } from "./roomTurn";
export { publicRoom } from "./publicRoom";
export { previewRoomCostume } from "./roomCostumePreview";
import { isDefaultName, uniqueNames } from "./roomNames";
export interface RoomPlayer {
  id: string;
  name: string;
  /** True while the name follows the player's character instead of a typed choice. */
  autoName?: boolean;
  costumeId?: string;
  tentativeCostume?: boolean;
  costumePreferences?: string[];
  /** Where this player shares their position, for everyone's-locations games. */
  locationId?: string;
  ready: boolean;
  spectator: boolean;
  watchOnly: boolean;
  submitted: boolean;
  total: number;
}
export interface ShotCommand {
  launcherId: string;
  originId?: string;
  azimuthDeg: number;
  elevationDeg: number;
  power: number;
}
export interface RoundScore {
  playerId: string;
  score: number;
  rawScore: number;
  missMeters: number | null;
  status: string;
  launch: ShotCommand;
}
export interface RoomState extends RoomResultSettings {
  protocol: 1;
  code: string;
  hostId: string;
  revision: number;
  modeId: string;
  originId: string;
  allowPlayerOrigins?: boolean;
  compassRules?: CompassRules;
  difficulty?: Difficulty; // Legacy state falls back to its compass rules.
  turnSeconds?: TurnLimit;
  turnEndsAt?: number | null;
  turnTimedOut?: boolean;
  /** Wall-clock time of the round's first accepted shot; gates the early-continue. */
  firstShotAt?: number | null;
  revealAdvanceAt?: number | null;
  replayGate?: ReplayGate | null;
  matchSerial?: number;
  /** What the aim screen shows of each place; absent means everything. */
  placeDisplay?: PlaceDisplay;
  /** The 32-bit seed that fixed this match's targets and launch origins; it makes a course link. */
  matchSeed?: number;
  /** The daily course selected in the lobby, shared by all players. */
  dailyCourse?: DailyCourseKey | undefined;
  /** Set on a full public lobby: its players move to this private room. */
  handoff?: { code: string; players: string[] };
  rounds: number;
  blind: boolean;
  toleranceDegrees: number;
  phase: "lobby" | "aim" | "reveal" | "complete";
  round: number;
  targetIds: string[];
  /** Launch origin for each round; absent on older rooms, which use `originId` throughout. */
  roundOriginIds?: string[];
  players: RoomPlayer[];
  results: RoundScore[];
}
const required = <T>(value: T | undefined, message: string): T => {
  if (value === undefined) throw new Error(message);
  return value;
};
function modePlaces(modeId: string): string[] {
  return required(findMode(modeId), "Invalid location collection").ids;
}
export function createRoom(code: string, hostId: string, hostName: string): RoomState {
  return {
    protocol: 1,
    code,
    hostId,
    revision: 0,
    modeId: "world",
    originId: "photo-times-square",
    // Everyone launches from where they are; the preset above is only the fallback.
    allowPlayerOrigins: true,
    rounds: defaultRounds,
    blind: true,
    toleranceDegrees: 1,
    compassRules: difficultyRules(defaultDifficulty).compass,
    phase: "lobby",
    round: 0,
    targetIds: [],
    players: uniqueNames([
      {
        id: hostId,
        name: hostName,
        ...(isDefaultName(hostName) ? { autoName: true } : {}),
        ready: true,
        spectator: false,
        watchOnly: false,
        submitted: false,
        total: 0,
      },
    ]),
    results: [],
  };
}
function change(state: RoomState, patch: Partial<RoomState>, renamedId?: string): RoomState {
  const next = { ...state, ...patch, revision: state.revision + 1 };
  return { ...next, players: uniqueNames(next.players, renamedId) };
}
function named(player: RoomPlayer, name: string): RoomPlayer {
  const rest: RoomPlayer = { ...player };
  delete rest.autoName;
  return isDefaultName(name) ? { ...rest, name, autoName: true } : { ...rest, name };
}
export function joinRoom(
  state: RoomState,
  id: string,
  name: string,
  spectator: boolean,
): RoomState {
  if (id.length < 2 || id.length > 80 || name.length < 1 || name.length > 50) return state;
  const existing = state.players.find((p) => p.id === id);
  if (existing)
    return change(
      state,
      { players: state.players.map((p) => (p.id === id ? named(p, name) : p)) },
      id,
    );
  if (!admitsGuest(state, spectator)) return state;
  const late = state.phase !== "lobby";
  return change(state, {
    players: [
      ...state.players,
      {
        id,
        name,
        ...(isDefaultName(name) ? { autoName: true } : {}),
        spectator: spectator || late,
        watchOnly: spectator,
        ready: false,
        submitted: false,
        total: 0,
      },
    ],
  });
}
/** Apply a local or remote request to the latest authoritative lobby state. */
export function claimRoomCostume(state: RoomState, id: string, costumeId: string): RoomState {
  if (state.phase !== "lobby" || !validCostume(costumeId)) return state;
  const player = state.players.find((member) => member.id === id);
  if (!player || player.spectator || player.costumeId === costumeId) return state;
  const taken = state.players.some(
    (member) => !member.spectator && member.id !== id && member.costumeId === costumeId,
  );
  if (taken && !canShareCostumes(state.players)) return state;
  return change(state, {
    players: state.players.map((member) => (member.id === id ? { ...member, costumeId } : member)),
  });
}
export function leaveLobby(state: RoomState, id: string): RoomState {
  if (state.phase !== "lobby" || state.hostId === id) return state;
  const players = state.players.filter((player) => player.id !== id);
  if (players.length === state.players.length) return state;
  return change(state, { players: releaseDuplicates(players) });
}
export function renameRoomPlayer(state: RoomState, id: string, name: string): RoomState {
  const player = state.players.find((member) => member.id === id);
  const cleaned = name.trim();
  if (!player || cleaned.length < 1 || cleaned.length > 40) return state;
  if (player.name === cleaned && !player.autoName) return state;
  if (player.autoName && isDefaultName(cleaned)) return state;
  return change(
    state,
    {
      players: state.players.map((member) => (member.id === id ? named(member, cleaned) : member)),
    },
    id,
  );
}
export function readyRoom(state: RoomState, id: string, ready: boolean): RoomState {
  if (state.phase !== "lobby" || !state.players.some((p) => p.id === id && !p.spectator))
    return state;
  return change(state, {
    players: state.players.map((p) => (p.id === id ? { ...p, ready } : p)),
  });
}
/** Record where a player shares their position, for everyone's-locations games. */
export function shareRoomLocation(state: RoomState, id: string, originId: string): RoomState {
  const player = state.players.find((p) => p.id === id);
  if (state.phase !== "lobby" || !player || player.spectator || player.locationId === originId)
    return state;
  return change(state, {
    players: state.players.map((p) => (p.id === id ? { ...p, locationId: originId } : p)),
  });
}
function validTolerance(tolerance: number): boolean {
  return Number.isFinite(tolerance) && tolerance >= 0 && tolerance <= 5;
}
export function configureRoom(
  state: RoomState,
  modeId: string,
  originId: string,
  rounds: number,
  blind: boolean,
  toleranceDegrees = state.toleranceDegrees,
  allowPlayerOrigins = state.allowPlayerOrigins ?? false,
  compassRules = difficultyRules(difficultyOf(state)).compass,
  difficulty = difficultyWithLegacy(difficultyOf(state), compassRules),
): RoomState {
  if (
    state.phase !== "lobby" ||
    !allowedRoomOrigin(originId, modePlaces(modeId)) ||
    !validRounds(rounds) ||
    !validTolerance(toleranceDegrees)
  )
    return state;
  return change(state, {
    modeId,
    originId,
    rounds,
    blind,
    toleranceDegrees,
    allowPlayerOrigins,
    difficulty,
    compassRules: difficultyRules(difficulty).compass,
  });
}
/** The targets and launch origins of a match; undefined when the lobby cannot start one yet. */
function matchPlan(
  state: RoomState,
  seed: number,
): { targetIds: string[]; originIds: string[] } | undefined {
  if (eachDestination(state.modeId)) return eachPlan(state);
  const targets = modePlaces(state.modeId).filter((id) => {
    const place = resolveOrigin(id);
    return place ? !sharesOrigin(state.originId, place) : id !== state.originId;
  });
  if (targets.length === 0) return undefined;
  const order = seededShuffle(targets, seed);
  const targetIds = Array.from({ length: state.rounds }, (_, i) =>
    required(order[i % order.length], "Missing target"),
  );
  return {
    targetIds,
    originIds: roundOriginIds(state.originId, targetIds, seed, modePlaces(state.modeId)),
  };
}
export function startRoom(state: RoomState, seed: number, now = Date.now()): RoomState {
  if (state.phase !== "lobby" || parsePublicRoom(state.code)) return state;
  if (!state.players.some((p) => !p.spectator)) return state;
  const plan = matchPlan(state, seed);
  if (!plan) return state;
  return change(state, {
    matchSerial: state.revision + 1,
    matchSeed: seed >>> 0,
    rounds: plan.targetIds.length,
    targetIds: plan.targetIds,
    roundOriginIds: plan.originIds,
    round: 0,
    phase: "aim",
    turnEndsAt: turnDeadline(state.turnSeconds, now),
    turnTimedOut: false,
    firstShotAt: null,
    results: [],
    players: fillCostumes(state.players).map((p) => ({
      ...p,
      submitted: false,
      total: 0,
    })),
  });
}
/** Validate a shot against the active round before recording it or running physics. */
export function validSubmission(
  state: RoomState,
  id: string,
  launch: ShotCommand,
  round: number,
): boolean {
  if (state.phase !== "aim" || state.round !== round) return false;
  if (state.results.some((result) => result.playerId === id)) return false;
  const params = [launch.azimuthDeg, launch.elevationDeg, launch.power];
  return (
    params.every(Number.isFinite) &&
    Math.abs(launch.elevationDeg) <= 90 &&
    launch.power >= 0 &&
    launch.power <= 1
  );
}
/** Record a shot already scored by the shooter's own device; nobody re-runs the physics. */
export function submitScored(
  state: RoomState,
  scored: RoundScore,
  round: number,
  now = Date.now(),
): RoomState {
  const active = expireRoomTurn(state, now);
  if (active !== state) return active;
  const player = state.players.find((p) => p.id === scored.playerId);
  if (!player || player.spectator || !validSubmission(state, scored.playerId, scored.launch, round))
    return state;
  return recordScore(state, scored, now);
}
function recordScore(state: RoomState, scored: RoundScore, now: number): RoomState {
  const id = scored.playerId;
  const results = [...state.results, scored];
  const players = state.players.map((p) =>
    p.id === id ? { ...p, submitted: true, total: p.total + scored.score } : p,
  );
  const complete = players.filter((p) => !p.spectator).every((p) => p.submitted);
  return change(state, {
    results,
    players,
    firstShotAt: state.firstShotAt ?? now,
    phase: complete ? "reveal" : "aim",
  });
}
export function advanceRoom(state: RoomState, now = Date.now()): RoomState {
  if (state.phase !== "reveal") return state;
  if (state.round + 1 === state.rounds)
    return change(state, {
      phase: "complete",
      turnEndsAt: null,
      revealAdvanceAt: null,
      replayGate: null,
    });
  return change(state, {
    phase: "aim",
    revealAdvanceAt: null,
    replayGate: null,
    turnEndsAt: turnDeadline(state.turnSeconds, now),
    turnTimedOut: false,
    firstShotAt: null,
    round: state.round + 1,
    results: [],
    players: fillCostumes(
      state.players.map((p) => ({
        ...p,
        submitted: false,
        spectator: p.watchOnly,
      })),
    ),
  });
}
/** Return to a room lobby without discarding guest identities or spectators. */
export function resetRoom(state: RoomState): RoomState {
  if (state.phase !== "complete") return state;
  return change(state, {
    phase: "lobby",
    turnEndsAt: null,
    turnTimedOut: false,
    round: 0,
    targetIds: [],
    roundOriginIds: [],
    results: [],
    players: releaseDuplicates(
      releaseMatchAssignments(state.players).map((p) => ({
        ...p,
        total: 0,
        submitted: false,
        spectator: p.watchOnly,
        ready: p.id === state.hostId,
      })),
    ),
  });
}
