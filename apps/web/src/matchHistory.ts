/**
 * Compact, local-only match history. Every player's launch command is already shared with the
 * room when a round is revealed, so each browser keeps them all to browse at the final standings.
 */
import {
  aimScoringRule,
  landingScoringRule,
  longRouteScoringRule,
  routeAimScoringRule,
  type ScoringRule,
} from "@gopher/engine";
import type { RoomState, ShotCommand } from "./room";
import { validOriginId } from "./launchOrigins";
import { validLaunch } from "./peerValidation";
import { validPublicShot } from "./publicShotValidation";
import { roomCapacity } from "./roomCostumes";
import { hasFinishedMultiplayer, markPlayedMilestone } from "./playerProgress/playedMilestones";
import { rememberMatch } from "./playerProgress/matchLedger";
import { archivedCourtScore } from "./roomAppeals";
import { exactLocalLaunch, type ApproximatePublicShot } from "./privateLaunchResult";
import { roomShotOrigin } from "./roomOrigins";

export interface ArchivedShot {
  /** Whose shot this is; entries saved before everyone was archived belong to the saver. */
  playerId?: string | undefined;
  round: number;
  originId: string;
  targetId: string;
  tolerance: number;
  scoringRule?: ScoringRule | undefined;
  score: number;
  appealBonus?: number | undefined;
  launch?: ShotCommand | undefined;
  publicShot?: ApproximatePublicShot | undefined;
}

function asRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function validArchiveFields(value: Record<string, unknown>): boolean {
  return (
    Number.isInteger(value.round) &&
    Number(value.round) >= 1 &&
    Number(value.round) <= 10 &&
    [undefined, aimScoringRule, routeAimScoringRule, landingScoringRule, longRouteScoringRule].some(
      (rule) => rule === value.scoringRule,
    ) &&
    finite(value.tolerance) &&
    finite(value.score) &&
    (value.appealBonus === undefined ||
      (Number.isSafeInteger(value.appealBonus) && Number(value.appealBonus) >= 1))
  );
}

function validArchivedShot(value: unknown): value is ArchivedShot {
  return (
    asRecord(value) &&
    validArchiveFields(value) &&
    validOriginId(value.originId) &&
    validOriginId(value.targetId) &&
    (value.playerId === undefined || typeof value.playerId === "string") &&
    (value.launch === undefined || validLaunch(value.launch)) &&
    validPublicShot(value.publicShot)
  );
}

/** Ten rounds for every seat in the room, including a full thirty-two-player match. */
const maxStored = 10 * roomCapacity;

function readStored(key: string, match: string): ArchivedShot[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (!asRecord(value) || value.match !== match || !Array.isArray(value.shots)) return [];
    const shots: unknown[] = value.shots;
    return shots.filter(validArchivedShot).slice(0, maxStored);
  } catch {
    return [];
  }
}

function matchIdentity(state: RoomState): string {
  return state.hostId + ":" + (state.matchSerial?.toString() ?? state.targetIds.join(","));
}

function archiveBonus(result: RoomState["results"][number] | undefined) {
  return result?.appealBonus ? { appealBonus: result.appealBonus } : {};
}

function archivedLaunch(
  state: RoomState,
  id: string,
  result: RoomState["results"][number] | undefined,
) {
  const local = exactLocalLaunch(state, id);
  return { launch: local ?? result?.launch, publicShot: local ? undefined : result?.publicShot };
}

function archiveRound(
  state: RoomState,
  id: string,
  draftOrigin?: string,
): ArchivedShot | undefined {
  if (state.phase !== "reveal" && state.phase !== "complete") return;
  const targetId = state.targetIds[state.round];
  const result = state.results.find(({ playerId }) => playerId === id);
  const { launch, publicShot } = archivedLaunch(state, id, result);
  const active = state.players.some((player) => player.id === id && !player.spectator);
  if (!targetId || (!result && !active)) return;
  return {
    playerId: id,
    round: state.round + 1,
    originId: roomShotOrigin(state, launch, draftOrigin),
    targetId,
    tolerance: state.toleranceDegrees,
    scoringRule: state.scoringRule,
    score: result?.score ?? 0,
    ...archiveBonus(result),
    launch,
    publicShot,
  };
}

function awardArchivedRow(entry: ArchivedShot, state: RoomState, id: string): ArchivedShot {
  const previous = entry.appealBonus ?? 0;
  const score = archivedCourtScore(entry.score, previous, state, entry.playerId ?? id, entry.round);
  if (score === entry.score) return entry;
  const bonus = score - entry.score + previous;
  return { ...entry, score, appealBonus: bonus || undefined };
}

function archiveRowKey(entry: ArchivedShot, localId: string): string {
  return `${entry.playerId ?? localId}:${entry.round.toString()}`;
}

function updateArchiveRows(
  shots: ArchivedShot[],
  state: RoomState,
  id: string,
  draftOrigin?: string,
): ArchivedShot[] {
  const known = new Map(shots.map((entry) => [archiveRowKey(entry, id), entry]));
  for (const player of state.players) {
    const entry = archiveRound(state, player.id, player.id === id ? draftOrigin : undefined);
    if (entry) {
      const key = archiveRowKey(entry, id);
      if (!known.has(key)) known.set(key, entry);
    }
  }
  const rows = [...known.values()].map((entry) => awardArchivedRow(entry, state, id));
  return rows.length === shots.length && rows.every((entry, i) => entry === shots[i])
    ? shots
    : rows.sort((a, b) => a.round - b.round);
}

export function createRoomShotArchive(code: string, id: string, solo = false) {
  const key = "gopher-match-shots:" + code + ":" + id;
  let match = "";
  let shots: ArchivedShot[] = [];
  return {
    record(state: RoomState, draftOrigin?: string): void {
      if (state.phase === "lobby") return;
      const next = matchIdentity(state);
      if (next !== match) {
        match = next;
        shots = readStored(key, match);
      }
      const updated = updateArchiveRows(shots, state, id, draftOrigin);
      const revised = updated !== shots;
      shots = updated;
      if (hasFinishedMultiplayer(state.phase, shots, id, solo)) markPlayedMilestone("multiplayer");
      if (revised || state.phase === "complete") rememberMatch(state, id, shots);
      if (!revised) return;
      try {
        sessionStorage.setItem(key, JSON.stringify({ match, shots }));
      } catch {
        // Keep playing with the in-memory history if storage is blocked.
      }
    },
    /** This browser's own shots. */
    shots: (): readonly ArchivedShot[] => shots.filter((entry) => (entry.playerId ?? id) === id),
    /** Every player's shots seen at a reveal, for browsing the final standings. */
    all: (): readonly ArchivedShot[] => shots,
  };
}
