/** room game code and checks. */
import type { ApproximatePublicShot } from "./privateLaunchResult";
import { roomMayStart, type CourseRequirement } from "./roomPackRequirement";
import type { CompassRules } from "./compassPolicy";
import {
  defaultDifficulty,
  difficultyOf,
  difficultyRules,
  difficultyWithLegacy,
  type Difficulty,
} from "./roomDifficulty";
import { getTriviaQuestion } from "./places/triviaClues";
import { turnDeadline, type TurnLimit } from "./turnTiming";
import {
  sharedAimStart,
  triviaPlaybackFor,
  type RoundAimClock,
  type TriviaPlayback,
} from "./roomTriviaReplay";
import type { RoomResultSettings } from "./resultDelays";
import type { DailyCourseKey } from "./lobbyCourse";
import type { SabotageDelivery } from "./roomSabotage";
import type { RobinHoodRaid } from "./robinHoodRaid";
import { hasCourtHold, type CourtAward, type CourtCase, type CourtRuling } from "./roomAppeals";
import type { CourtOffer } from "./courtTurnChoice";
import type { ReplayGate } from "./roomReview";
export { resetRoom } from "./roomReset";
export { revealRoom } from "./roomReview";
import { expireRoomTurn } from "./roomTurn";
import { defaultRounds, validRounds } from "./games";
import { findMode } from "./locations";
import { matchPlan } from "./roomCoursePlan";
import { lobbyGameId } from "./roomGameSeed";
import type { PlaceDisplay } from "./placeDisplay";
import { isPermittedElevation, type ShotMode } from "./roomControls";
import { allowedRoomOrigin } from "./launchOrigins";
import {
  fillCostumes,
  costumeSharingAtThreshold,
  restorePlayerSeats,
  validCostume,
} from "./roomCostumes";
export { canContinueEarly, configureRoomTurnLimit, expireRoomTurn } from "./roomTurn";
export { publicRoom } from "./publicRoom";
export { previewRoomCostume } from "./roomCostumePreview";
import { isDefaultName, uniqueNames } from "./roomNames";
import { change } from "./roomMembership";
export { joinRoom, leaveLobby, readyRoom, renameRoomPlayer } from "./roomMembership";
import type { ScoringRule } from "@gopher/engine";
export interface RoomPlayer {
  id: string;
  name: string;
  /** True while the name follows the player's character instead of a typed choice. */
  autoName?: boolean;
  /** Typed name retained temporarily while its displayed nickname has a suffix. */
  requestedName?: string;
  supportsAimScoring?: boolean;
  supportsRouteScoring?: boolean;
  supportsLandingScoring?: boolean;
  supportsLongRouteScoring?: boolean;
  supportsSharedAim?: boolean;
  supportsScoreAppeals?: boolean;
  supportsSharedCourt?: true;
  supportsRobinHood?: boolean;
  supportsSabotage?: boolean;
  supportsPrankGifts?: boolean;
  supportsGagOGram?: boolean;
  supportsGagConsent?: boolean;
  costumeId?: string;
  tentativeCostume?: boolean;
  costumePreferences?: string[];
  /** Where this player shares their position, for everyone's-locations games. */
  locationId?: string;
  ready: boolean;
  tutorial?: boolean;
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
  longRouteBonus?: number;
  appealBonus?: number;
  missMeters: number | null;
  status: string;
  launch: ShotCommand;
  publicShot?: ApproximatePublicShot;
}
export interface RoomState extends RoomResultSettings {
  protocol: 1;
  scoringRule?: ScoringRule | undefined;
  code: string;
  hostId: string;
  revision: number;
  modeId: string;
  originId: string;
  allowPlayerOrigins?: boolean;
  compassRules?: CompassRules;
  shotMode?: ShotMode;
  compassAllowed?: boolean;
  difficulty?: Difficulty; // Legacy state falls back to its compass rules.
  turnSeconds?: TurnLimit;
  turnEndsAt?: number | null;
  turnTimedOut?: boolean;
  triviaPlayback?: TriviaPlayback | null;
  aimClock?: RoundAimClock | null;
  /** Wall-clock time of the round's first accepted shot; gates the early-continue. */
  firstShotAt?: number | null;
  revealAdvanceAt?: number | null;
  replayGate?: ReplayGate | null;
  scoreAppealCases?: readonly CourtCase[] | undefined;
  scoreAppealCount?: number | undefined;
  courtRulings?: readonly CourtRuling[] | undefined;
  courtOffer?: CourtOffer | undefined;
  scoreAppealAwards?: readonly CourtAward[] | undefined;
  robinHoodRaid?: RobinHoodRaid;
  sabotage?: readonly SabotageDelivery[];
  prankGifts?: true;
  gagOGramChoice?: true;
  gagConsent?: true;
  courseRequirement?: CourseRequirement;
  courseReceipts?: Readonly<Record<string, boolean>>;
  coursePrepared?: { modeId: string; originId: string; rounds: number };
  matchSerial?: number;
  lobbyOpenedAt?: number;
  lobbyCycle?: number;
  matchId?: string;
  /** Color slots by player ID, assigned once and appended as players enter the match. */
  matchColorOrder?: string[];
  /** What the aim screen shows of each place; absent means everything. */
  placeDisplay?: PlaceDisplay;
  /** The 32-bit seed that fixed this match's targets and launch origins; it makes a course link. */
  matchSeed?: number;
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
  /** Once ten real outfits are in use, keep the wardrobe open for this room. */
  costumeSharing?: true;
  /** Preserve chosen duplicate names even if a large room later shrinks. */
  largeRoomNames?: true;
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
export function createRoom(
  code: string,
  hostId: string,
  hostName: string,
  supportsAimScoring?: boolean,
  supportsRouteScoring?: boolean,
  supportsLandingScoring?: boolean,
  supportsLongRouteScoring?: boolean,
  supportsSharedAim?: boolean,
  joinedAt = Date.now(),
  supportsScoreAppeals?: boolean,
  supportsRobinHood?: boolean,
): RoomState {
  return {
    protocol: 1,
    code,
    hostId,
    revision: 0,
    lobbyOpenedAt: joinedAt,
    lobbyCycle: 0,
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
        ...(supportsAimScoring && { supportsAimScoring: true }),
        ...(supportsRouteScoring && { supportsRouteScoring: true }),
        ...(supportsLandingScoring && { supportsLandingScoring: true }),
        ...(supportsLongRouteScoring && { supportsLongRouteScoring: true }),
        ...(supportsSharedAim && { supportsSharedAim: true }),
        ...(supportsScoreAppeals && { supportsScoreAppeals: true }),
        ...(supportsRobinHood && { supportsRobinHood: true }),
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
/** Apply a local or remote request to the latest authoritative lobby state. */
export function claimRoomCostume(state: RoomState, id: string, costumeId: string): RoomState {
  if (state.phase !== "lobby" || !validCostume(costumeId)) return state;
  const player = state.players.find((member) => member.id === id);
  if (!player || player.spectator || player.costumeId === costumeId) return state;
  const taken = state.players.some(
    (member) => !member.spectator && member.id !== id && member.costumeId === costumeId,
  );
  if (taken && !state.costumeSharing && !costumeSharingAtThreshold(state.players)) return state;
  return change(state, {
    players: state.players.map((member) => (member.id === id ? { ...member, costumeId } : member)),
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
function roomShotDeadline(state: RoomState, now: number, target?: string): number | null {
  const question = target === undefined ? undefined : getTriviaQuestion(state.modeId, target);
  return turnDeadline(state.turnSeconds, now, state.modeId, question);
}
export function startRoom(
  state: RoomState,
  seed: number,
  now = Date.now(),
  scoringRule?: ScoringRule,
  aimClock?: RoundAimClock,
): RoomState {
  if (!roomMayStart(state)) return state;
  const plan = matchPlan(state, seed);
  if (!plan) return state;
  const begins = aimClock?.opensAt ?? now;
  const next = change(state, {
    scoringRule,
    matchSerial: state.revision + 1,
    matchId: lobbyGameId(state),
    matchSeed: seed >>> 0,
    rounds: plan.targetIds.length,
    targetIds: plan.targetIds,
    roundOriginIds: plan.originIds,
    round: 0,
    phase: "aim",
    aimClock: aimClock ?? null,
    turnEndsAt: roomShotDeadline(state, begins, plan.targetIds[0]),
    triviaPlayback: triviaPlaybackFor(state, begins, plan.targetIds[0]),
    turnTimedOut: false,
    firstShotAt: null,
    results: [],
    players: fillCostumes(restorePlayerSeats(state.players), state.costumeSharing).map((p) => ({
      ...p,
      submitted: false,
      total: 0,
    })),
  });
  if (!scoringRule) delete next.scoringRule;
  return next;
}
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
    isPermittedElevation(state.shotMode, launch.elevationDeg) &&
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
  const begins = sharedAimStart(state);
  if (begins !== undefined && now < begins) return state;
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
export function advanceRoom(
  state: RoomState,
  now = Date.now(),
  aimClock?: RoundAimClock,
): RoomState {
  if (state.phase !== "reveal" || hasCourtHold(state)) return state;
  if (state.round + 1 === state.rounds)
    return change(state, {
      phase: "complete",
      courtOffer: undefined,
      turnEndsAt: null,
      triviaPlayback: null,
      aimClock: null,
      revealAdvanceAt: null,
      replayGate: null,
    });
  const begins = aimClock?.opensAt ?? now;
  return change(state, {
    phase: "aim",
    courtOffer: undefined,
    aimClock: aimClock ?? null,
    revealAdvanceAt: null,
    replayGate: null,
    turnEndsAt: roomShotDeadline(state, begins, state.targetIds[state.round + 1]),
    triviaPlayback: triviaPlaybackFor(state, begins, state.targetIds[state.round + 1]),
    turnTimedOut: false,
    firstShotAt: null,
    round: state.round + 1,
    results: [],
    players: fillCostumes(
      restorePlayerSeats(state.players).map((p) => ({
        ...p,
        submitted: false,
      })),
      state.costumeSharing,
    ),
  });
}
