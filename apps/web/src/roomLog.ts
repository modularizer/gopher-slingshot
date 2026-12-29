/**
 * Room state as an ordered log of events that every browser folds the same way, so no single
 * player's browser is the host. Any set of events merges into one agreed order, and the room is
 * rebuilt from that order using the same pure rules as before.
 */
import {
  aimScoringRule,
  landingScoringRule,
  longRouteScoringRule,
  routeAimScoringRule,
} from "@gopher/engine";
import { applyDailyMarker, dailySeed, type DailyCourseKey } from "./lobbyCourse";
import type { CompassRules } from "./compassPolicy";
import {
  advanceRoom,
  claimRoomCostume,
  shareRoomLocation,
  configureRoom,
  configureRoomTurnLimit,
  createRoom,
  joinRoom,
  previewRoomCostume,
  readyRoom,
  renameRoomPlayer,
  resetRoom,
  revealRoom,
  startRoom,
  submitScored,
  canContinueEarly,
  expireRoomTurn,
  type RoomState,
  type RoundScore,
} from "./room";
import { applyRoomAppeal, markSharedCourt, type AppealCommand } from "./roomAppeals";
import { roundAimClock } from "./roomTriviaReplay";
import { departRoomPlayer } from "./roomDeparture";
import { setRoomObserver } from "./roomObserver";
import { canStartRematch, handOffLobby } from "./publicLobby";
import { configureResultDelays, type ResultDelays } from "./resultDelays";
import { canSkipPodium, refreshRoomReview, setRoomReviewReady } from "./roomReview";
import type { ShotMode } from "./roomControls";
import type { Difficulty } from "./roomDifficulty";
import { configurePlaceDisplay, type PlaceDisplay } from "./placeDisplay";
import { configureRoundGlobe, type RoundGlobeMode } from "./roundGlobeMode";
import {
  applySabotage,
  freezePrankGifts,
  markSabotageSupport,
  offerGag,
  type SabotageCommand,
} from "./roomSabotage";
import {
  noteCourseReceipt,
  sealCourse,
  setCourseRequirement,
  type CourseReceipt,
  type CourseRequirement,
} from "./roomPackRequirement";
import { raidRunawayLeader } from "./robinHoodRaid";
import { replayRoomTrivia } from "./roomTriviaReplay";
import type { TurnLimit } from "./turnTiming";

/** What one player did. The sender is the event's `peer`, never a field inside the body. */
export type RoomEventBody =
  | {
      kind: "hello";
      name: string;
      spectator: boolean;
      tutorial?: boolean;
      aimScoring?: true;
      routeScoring?: true;
      landingScoring?: true;
      longRouteScoring?: true;
      sharedAim?: true;
      scoreAppeals?: true;
      sharedCourt?: true;
      robinHood?: true;
      sabotage?: true;
      prankGifts?: true;
      gagOGram?: true;
      gagConsent?: true;
    }
  | {
      kind: "ready";
      ready: boolean;
      tutorial?: boolean;
      sabotage?: SabotageCommand;
      prankGift?: SabotageCommand;
      gagInvite?: SabotageCommand;
      coursePack?: CourseRequirement | null;
      courseReceipt?: CourseReceipt;
      sealCourse?: string;
    }
  | { kind: "costume"; costumeId: string }
  | { kind: "location"; originId: string }
  | { kind: "preview"; preferences: string[] }
  | { kind: "rename"; name: string }
  | { kind: "observer"; observing: boolean }
  | {
      kind: "config";
      modeId: string;
      originId: string;
      rounds: number;
      blind: boolean;
      toleranceDegrees: number;
      allowPlayerOrigins: boolean;
      compassRules: CompassRules;
      difficulty?: Difficulty;
      shotMode?: ShotMode;
      compassAllowed?: boolean;
      dailyCourse?: DailyCourseKey | null;
    }
  | { kind: "turn-limit"; seconds: TurnLimit }
  | { kind: "result-delays"; delays: ResultDelays }
  | { kind: "globe-mode"; mode: RoundGlobeMode }
  | { kind: "place-display"; display: PlaceDisplay }
  | {
      kind: "start";
      seed: number;
      scoringRule?: typeof aimScoringRule;
      routeScoring?: true;
      landingScoring?: true;
      longRouteScoring?: true;
      sharedAim?: true;
    }
  | { kind: "shot"; round: number; scored: RoundScore; roundAt?: number }
  | { kind: "expire"; round: number }
  | { kind: "trivia-replay"; round: number; replay: number }
  | { kind: "early"; round: number; roundAt?: number }
  | { kind: "review"; round: number; ready: boolean; skip?: boolean; appeal?: AppealCommand }
  | { kind: "advance"; round: number; sharedAim?: true; aimAt?: number }
  | { kind: "depart" }
  | { kind: "reset" }
  | { kind: "handoff"; code: string };

export interface RoomEvent {
  /** Lamport clock: higher than every event its sender had seen, so causes sort before effects. */
  lc: number;
  peer: string;
  /** Per-sender counter; with `peer` it identifies the event and drops duplicates. */
  seq: number;
  /** Sender's wall-clock time, used only as the "now" for lobby epochs and deadlines. */
  at: number;
  body: RoomEventBody;
}

export const eventKey = (event: RoomEvent): string => `${event.peer}:${event.seq.toString()}`;

/** The one agreed order: by clock, then sender, then that sender's counter. */
export function compareEvents(a: RoomEvent, b: RoomEvent): number {
  if (a.lc !== b.lc) return a.lc - b.lc;
  if (a.peer !== b.peer) return a.peer < b.peer ? -1 : 1;
  return a.seq - b.seq;
}

/** Union of two logs, de-duplicated and in the agreed order. Merging is order-independent. */
export function mergeEvents(
  log: readonly RoomEvent[],
  incoming: readonly RoomEvent[],
): RoomEvent[] {
  const byKey = new Map<string, RoomEvent>();
  for (const event of [...log, ...incoming]) byKey.set(eventKey(event), event);
  return [...byKey.values()].sort(compareEvents);
}

/** Stamp a new event from `peer`, after everything in `log`. */
export function nextEvent(
  log: readonly RoomEvent[],
  peer: string,
  body: RoomEventBody,
  at: number,
): RoomEvent {
  let lc = 0;
  let seq = 0;
  for (const event of log) {
    lc = Math.max(lc, event.lc);
    if (event.peer === peer) seq = Math.max(seq, event.seq);
  }
  return { lc: lc + 1, peer, seq: seq + 1, at, body };
}

/** Make `leaving` no longer the room's first player, so the rules let them go. */
function releaseFirstPlayer(state: RoomState, leaving: string): RoomState {
  if (state.hostId !== leaving) return state;
  const next = state.players.find((player) => player.id !== leaving);
  return next ? { ...state, hostId: next.id } : state;
}

type Handler<K extends RoomEventBody["kind"]> = (
  state: RoomState,
  peer: string,
  at: number,
  body: Extract<RoomEventBody, { kind: K }>,
) => RoomState;
type Handlers = { [K in RoomEventBody["kind"]]: Handler<K> };

/** Keep the v2 wire marker; older peers accept the event and continue using their shared rule. */
function matchScoringRule(state: RoomState, body: Extract<RoomEventBody, { kind: "start" }>) {
  const players = state.players.filter((p) => !p.spectator);
  if (body.scoringRule !== aimScoringRule || !players.every((p) => p.supportsAimScoring))
    return undefined;
  if (body.landingScoring && players.every((p) => p.supportsLandingScoring)) {
    return body.longRouteScoring && players.every((p) => p.supportsLongRouteScoring)
      ? longRouteScoringRule
      : landingScoringRule;
  }
  return body.routeScoring && players.every((p) => p.supportsRouteScoring)
    ? routeAimScoringRule
    : aimScoringRule;
}

const handlers: Handlers = {
  hello: (state, peer, _at, body) =>
    joinRoom(
      state,
      peer,
      body.name,
      body.spectator,
      body.tutorial,
      body.aimScoring,
      body.routeScoring,
      body.landingScoring,
      body.longRouteScoring,
      body.sharedAim,
      body.scoreAppeals,
      body.robinHood,
    ),
  ready: (state, peer, _at, body) => {
    if (body.coursePack !== undefined) return setCourseRequirement(state, peer, body.coursePack);
    if (body.courseReceipt) return noteCourseReceipt(state, peer, body.courseReceipt);
    if (body.sealCourse) return sealCourse(state, peer, body.sealCourse);
    if (body.gagInvite) return offerGag(state, peer, body.gagInvite);
    const prank = body.sabotage ?? body.prankGift;
    return prank
      ? applySabotage(state, peer, prank)
      : readyRoom(state, peer, body.ready, body.tutorial);
  },
  costume: (state, peer, _at, body) => claimRoomCostume(state, peer, body.costumeId),
  location: (state, peer, _at, body) => shareRoomLocation(state, peer, body.originId),
  preview: (state, peer, _at, body) => previewRoomCostume(state, peer, body.preferences),
  rename: (state, peer, _at, body) => renameRoomPlayer(state, peer, body.name),
  observer: (state, peer, _at, body) => setRoomObserver(state, peer, body.observing),
  config: (state, _peer, _at, body) => {
    const next = configureRoom(
      state,
      body.modeId,
      body.originId,
      body.rounds,
      body.blind,
      body.toleranceDegrees,
      body.allowPlayerOrigins,
      body.compassRules,
      body.difficulty,
    );
    if (next === state) return state;
    const selected =
      body.dailyCourse === null ? undefined : (body.dailyCourse ?? state.dailyCourse);
    return applyDailyMarker(
      {
        ...next,
        ...(body.shotMode !== undefined && { shotMode: body.shotMode }),
        ...(body.compassAllowed !== undefined && { compassAllowed: body.compassAllowed }),
      },
      selected,
    );
  },
  "turn-limit": (state, _peer, _at, body) => configureRoomTurnLimit(state, body.seconds),
  "result-delays": (state, _peer, _at, body) => configureResultDelays(state, body.delays),
  "globe-mode": (state, _peer, _at, body) => configureRoundGlobe(state, body.mode),
  "place-display": (state, _peer, _at, body) => configurePlaceDisplay(state, body.display),
  start: (state, peer, at, body) =>
    state.courseRequirement && peer !== state.hostId
      ? state
      : startRoom(
          state,
          dailySeed(state.dailyCourse) ?? body.seed,
          at,
          matchScoringRule(state, body),
          roundAimClock(state, peer, at, body.sharedAim === true),
        ),
  // A shot only counts for its own sender, so one player cannot score for another.
  shot: (state, peer, at, body) => {
    if (body.scored.playerId !== peer) return state;
    const shotAt = state.aimClock ? body.roundAt : at;
    return shotAt === undefined ? state : submitScored(state, body.scored, body.round, shotAt);
  },
  "trivia-replay": (state, peer, at, body) =>
    replayRoomTrivia(state, peer, body.round, body.replay, at),
  expire: (state, _peer, at, body) =>
    state.round === body.round ? expireRoomTurn(state, at) : state,
  early: (state, peer, at, body) =>
    state.players.some((player) => player.id === peer && !player.spectator) &&
    state.round === body.round &&
    canContinueEarly(state, state.aimClock ? (body.roundAt ?? at) : at)
      ? revealRoom(state)
      : state,
  review: (state, peer, at, body) =>
    body.appeal === undefined
      ? setRoomReviewReady(state, body.round, body.ready, at, peer, body.skip)
      : applyRoomAppeal(state, peer, body.round, at, body.appeal),
  advance: (state, peer, at, body) =>
    state.phase === "reveal" &&
    state.round === body.round &&
    (canSkipPodium(state) || (state.revealAdvanceAt != null && at >= state.revealAdvanceAt))
      ? advanceRoom(
          state,
          at,
          roundAimClock(state, peer, body.aimAt ?? at, body.sharedAim === true),
        )
      : state,
  depart: (state, peer) => departRoomPlayer(releaseFirstPlayer(state, peer), peer),
  reset: (state, peer, at) => (canStartRematch(state, peer) ? resetRoom(state, at) : state),
  handoff: (state, _peer, _at, body) => handOffLobby(state, body.code),
};

function apply(
  state: RoomState | undefined,
  code: string,
  event: RoomEvent,
): RoomState | undefined {
  const { body, peer, at } = event;
  if (!state) {
    // The first player to join, in the agreed order, starts the room; spectators cannot.
    return body.kind === "hello" && !body.spectator
      ? markSharedCourt(
          markSabotageSupport(
            createRoom(
              code,
              peer,
              body.name,
              body.aimScoring,
              body.routeScoring,
              body.landingScoring,
              body.longRouteScoring,
              body.sharedAim,
              at,
              body.scoreAppeals,
              body.robinHood,
            ),
            peer,
            body.sabotage,
            body.prankGifts,
            body.gagOGram,
            body.gagConsent,
          ),
          peer,
          body.sharedCourt,
        )
      : undefined;
  }
  const handler = handlers[body.kind] as Handler<typeof body.kind>;
  const handled = handler(state, peer, at, body);
  const next = updatePrankCapabilities(state, handled, body, peer);
  const revealed = state.phase === "aim" && next.phase === "reveal";
  return refreshRoomReview(revealed ? raidRunawayLeader(next) : next, at);
}

function updatePrankCapabilities(
  before: RoomState,
  handled: RoomState,
  body: RoomEventBody,
  peer: string,
): RoomState {
  if (body.kind === "hello")
    return markSharedCourt(
      markSabotageSupport(
        handled,
        peer,
        body.sabotage,
        body.prankGifts,
        body.gagOGram,
        body.gagConsent,
      ),
      peer,
      body.sharedCourt,
    );
  return body.kind === "start" && before.phase === "lobby" && handled.phase === "aim"
    ? freezePrankGifts(handled)
    : handled;
}

/** Rebuild the room from every event; `undefined` until someone has joined. */
export function foldRoom(code: string, events: readonly RoomEvent[]): RoomState | undefined {
  let state: RoomState | undefined;
  for (const event of [...events].sort(compareEvents)) state = apply(state, code, event);
  return state;
}
