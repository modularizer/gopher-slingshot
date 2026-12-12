/** Courtroom points are local-match bonuses, never edits to the shot physics or flat accuracy. */
import type { RoomState, RoundScore } from "./room";

export const courtWaitMs = 16_000;
const caseExpiresMs = 75_000;
export interface CourtCase {
  who: string;
  round: number;
  ticket: string;
  filedAt: number;
}
export interface CourtAward {
  who: string;
  round: number;
  bonus: number;
}
export interface AppealCommand {
  match: string;
  ticket: string;
  action: "file" | "verdict" | "withdraw";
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

function fileCase(
  state: RoomState,
  who: string,
  round: number,
  at: number,
  command: AppealCommand,
): RoomState {
  if (round !== state.round || !eligibleAppeal(state, who, command.match)) return state;
  const old = state.scoreAppealCases?.find((item) => item.who === who);
  if (old && at - old.filedAt <= caseExpiresMs) return state;
  return {
    ...state,
    revision: state.revision + 1,
    scoreAppealCases: [
      ...remainingCases(state, who, at),
      { who, round, ticket: command.ticket, filedAt: at },
    ],
  };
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
  const old = state.scoreAppealCases?.find(
    (item) => item.who === who && item.ticket === command.ticket && item.round === round,
  );
  if (!old) return state;
  const cases = remainingCases(state, who, at);
  if (command.action === "withdraw")
    return { ...state, revision: state.revision + 1, scoreAppealCases: cases };
  const delay = at - old.filedAt;
  return delay < courtWaitMs || delay > caseExpiresMs ? state : withBonus(state, old, cases);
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
