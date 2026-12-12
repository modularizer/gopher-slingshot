/** Courtroom points are local-match bonuses, never edits to the shot physics or flat accuracy. */
import {
  courtCanFile,
  courtReservationExpired,
  courtTurnChoice,
  expireCourtReservation,
  offerCourtTurn,
} from "./courtTurnChoice";
import type { RoomState, RoundScore } from "./room";

export const courtWaitMs = 16_000;
const caseExpiresMs = 75_000;
export type CourtEvidence = "cookie" | "glitch";
export type CourtDecision = "granted" | "denied";

export interface CourtCase {
  who: string;
  round: number;
  ticket: string;
  filedAt: number;
  shared?: true;
  evidence?: CourtEvidence;
}
export interface CourtRuling extends CourtCase {
  decision: CourtDecision;
  ruledAt: number;
}
export interface CourtAward {
  who: string;
  round: number;
  bonus: number;
}
export interface AppealCommand {
  match: string;
  ticket: string;
  action: "file" | "verdict" | "withdraw" | "again" | "proceed" | "release";
  evidence?: CourtEvidence;
}

/** Old builds keep their original playback and timing in mixed-version rooms. */
export function sharedCourtEnabled(state: RoomState): boolean {
  return state.players.every((p) => p.spectator || p.supportsSharedCourt === true);
}

/** Negotiate shared courtroom behavior through the existing room hello. */
export function markSharedCourt(state: RoomState, who: string, supported?: true): RoomState {
  const player = state.players.find((p) => p.id === who);
  if (!supported || state.phase !== "lobby" || !player || player.supportsSharedCourt) return state;
  return {
    ...state,
    revision: state.revision + 1,
    players: state.players.map((p) => (p === player ? { ...p, supportsSharedCourt: true } : p)),
  };
}

/** A shared case blocks the current reveal, even if everyone voted to skip. */
export function hasCourtHold(state: RoomState): boolean {
  return (
    state.courtOffer?.kind === "reserved" ||
    (state.scoreAppealCases?.some((item) => item.shared && item.round === state.round) ?? false)
  );
}

function abandoned(item: CourtCase, now: number): boolean {
  return item.shared === true && now - item.filedAt > caseExpiresMs;
}

/** Expire abandoned hearings at a replicated event timestamp. */
export function expireCourtHolds(previous: RoomState, now: number): RoomState {
  const state = expireCourtReservation(previous, now);
  const cases = state.scoreAppealCases;
  if (!cases) return state;
  const open = cases.filter((item) => !abandoned(item, now));
  return open.length !== cases.length
    ? { ...state, scoreAppealCases: open, revision: state.revision + 1 }
    : state;
}

/** Let room automation publish a review tick if an appellant disappeared. */
export function courtHoldExpired(state: RoomState, now: number): boolean {
  return (
    courtReservationExpired(state, now) ||
    (state.scoreAppealCases?.some((item) => abandoned(item, now)) ?? false)
  );
}

function usingCourt(state: RoomState, who: string, match: string): boolean {
  if (state.phase === "lobby" || state.matchId !== match) return false;
  if (!state.players.some((p) => p.id === who && !p.spectator)) return false;
  return state.players.every((p) => p.spectator || p.supportsScoreAppeals === true);
}

/** File only after this player's shot is revealed, and only one open case at a time. */
export function eligibleAppeal(
  state: RoomState,
  who: string,
  match: string,
): RoundScore | undefined {
  if (state.phase !== "complete" && state.phase !== "reveal") return;
  if (!usingCourt(state, who, match)) return;
  return state.results.find((shot) => shot.playerId === who && shot.status !== "no-shot");
}

function remainingCases(state: RoomState, who: string, at: number): CourtCase[] {
  return (state.scoreAppealCases ?? []).filter(
    (item) => item.who !== who && at - item.filedAt <= caseExpiresMs,
  );
}

function awardHistory(state: RoomState, { who, round }: CourtCase): CourtAward[] {
  const rows = state.scoreAppealAwards ?? [];
  const prior = rows.find((entry) => entry.who === who && entry.round === round);
  if (!prior) return [...rows, { who, round, bonus: 1 }];
  return rows.map((entry) => (entry === prior ? { ...entry, bonus: entry.bonus + 1 } : entry));
}

function withBonus(state: RoomState, pending: CourtCase, cases: CourtCase[]): RoomState {
  const { who, round } = pending;
  return {
    ...state,
    revision: state.revision + 1,
    scoreAppealCases: cases,

    scoreAppealAwards: awardHistory(state, pending),
    scoreAppealCount: (state.scoreAppealCount ?? 0) + 1,
    results:
      round === state.round
        ? state.results.map((row) =>
            row.playerId === who
              ? { ...row, score: row.score + 1, appealBonus: (row.appealBonus ?? 0) + 1 }
              : row,
          )
        : state.results,
    players: state.players.map((player) =>
      player.id === who ? { ...player, total: player.total + 1 } : player,
    ),
  };
}

function sharedReviewHold(state: RoomState): Partial<RoomState> {
  const gate = state.replayGate;
  return { revealAdvanceAt: null, ...(gate && { replayGate: { ...gate, skip: [] } }) };
}

function courtCase(
  who: string,
  round: number,
  filedAt: number,
  command: AppealCommand,
  shared: boolean,
): CourtCase {
  return {
    who,
    round,
    ticket: command.ticket,
    filedAt,
    ...(shared && { shared: true }),
    ...(command.evidence && { evidence: command.evidence }),
  };
}

function canAcceptFiling(
  state: RoomState,
  who: string,
  round: number,
  at: number,
  match: string,
): boolean {
  return (
    round === state.round &&
    Boolean(eligibleAppeal(state, who, match)) &&
    courtCanFile(state, who, at)
  );
}

function fileCase(
  state: RoomState,
  who: string,
  round: number,
  at: number,
  command: AppealCommand,
): RoomState {
  if (!canAcceptFiling(state, who, round, at, command.match)) return state;
  if (command.evidence === "glitch" && !sharedCourtEnabled(state)) return state;
  const old = state.scoreAppealCases?.find((item) => item.who === who);
  if (old && at - old.filedAt <= caseExpiresMs) return state;
  const shared = sharedCourtEnabled(state) && state.players.filter((p) => !p.spectator).length > 1;
  return {
    ...state,
    revision: state.revision + 1,
    ...(shared && sharedReviewHold(state)),
    courtOffer: undefined,
    scoreAppealCases: [
      ...remainingCases(state, who, at),
      courtCase(who, round, at, command, shared),
    ],
  };
}

function recordRuling(
  state: RoomState,
  pending: CourtCase,
  cases: CourtCase[],
  at: number,
): RoomState {
  const decision = pending.evidence === "glitch" ? "denied" : "granted";
  const next =
    decision === "granted"
      ? withBonus(state, pending, cases)
      : { ...state, scoreAppealCases: cases, revision: state.revision + 1 };
  const ruling = { ...pending, ruledAt: at, decision } as const;
  return offerCourtTurn(
    {
      ...next,
      courtRulings: [
        ...(state.courtRulings ?? []).filter(({ who }) => who !== pending.who),
        ruling,
      ],
    },
    ruling,
  );
}

/** Replay duplicates are absorbed by the log; each new fully heard case pays exactly +1. */
export function applyRoomAppeal(
  state: RoomState,
  who: string,
  round: number,
  at: number,
  command: AppealCommand,
): RoomState {
  if (!usingCourt(state, who, command.match)) return state;
  if (command.action === "file") return fileCase(state, who, round, at, command);
  if (command.action === "again" || command.action === "proceed" || command.action === "release")
    return courtTurnChoice(expireCourtReservation(state, at), who, round, at, command);
  return settleCase(state, who, round, at, command);
}

function settleCase(
  state: RoomState,
  who: string,
  round: number,
  at: number,
  command: AppealCommand,
): RoomState {
  const old = state.scoreAppealCases?.find(
    (item) => item.who === who && item.ticket === command.ticket && item.round === round,
  );
  if (!old) return state;
  const cases = remainingCases(state, who, at);
  if (command.action === "withdraw")
    return { ...state, revision: state.revision + 1, scoreAppealCases: cases };
  const delay = at - old.filedAt;
  return delay < courtWaitMs || delay > caseExpiresMs ? state : recordRuling(state, old, cases, at);
}

/** Project late awards onto stored earlier shots without re-running their score or trajectory. */
export function archivedCourtScore(
  score: number,
  previous: number,
  state: RoomState,
  who: string,
  archiveRound: number,
): number {
  const bonus =
    state.scoreAppealAwards?.find((entry) => entry.who === who && entry.round === archiveRound - 1)
      ?.bonus ?? 0;
  return score - previous + bonus;
}
