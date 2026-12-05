/**
 * Compact, local-only match history. Every player's launch command is already shared with the
 * room when a round is revealed, so each browser keeps them all to browse at the final standings.
 */
import type { PhysicalResult } from "@gopher/engine";
import type { MatchGlobeShot } from "./MatchGlobe";
import type { RoomState, ShotCommand } from "./room";
import type { Place } from "./locations";
import { resolveOrigin, validOriginId } from "./launchOrigins";
import { validLaunch } from "./peerValidation";
import { roomShotOrigin } from "./roomOrigins";
import { reconstructRoomShot } from "./roomView";

export interface ArchivedShot {
  /** Whose shot this is; entries saved before everyone was archived belong to the saver. */
  playerId?: string | undefined;
  round: number;
  originId: string;
  targetId: string;
  tolerance: number;
  score: number;
  launch?: ShotCommand | undefined;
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
    finite(value.tolerance) &&
    finite(value.score)
  );
}

function validArchivedShot(value: unknown): value is ArchivedShot {
  return (
    asRecord(value) &&
    validArchiveFields(value) &&
    validOriginId(value.originId) &&
    validOriginId(value.targetId) &&
    (value.playerId === undefined || typeof value.playerId === "string") &&
    (value.launch === undefined || validLaunch(value.launch))
  );
}

/** Ten rounds for up to twenty players. */
const maxStored = 200;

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

function archiveRound(
  state: RoomState,
  id: string,
  draftOrigin?: string,
): ArchivedShot | undefined {
  if (state.phase !== "reveal" && state.phase !== "complete") return;
  const targetId = state.targetIds[state.round];
  const result = state.results.find(({ playerId }) => playerId === id);
  const active = state.players.some((player) => player.id === id && !player.spectator);
  if (!targetId || (!result && !active)) return;
  return {
    playerId: id,
    round: state.round + 1,
    originId: roomShotOrigin(state, result?.launch, draftOrigin),
    targetId,
    tolerance: state.toleranceDegrees,
    score: result?.score ?? 0,
    launch: result?.launch,
  };
}

export function createRoomShotArchive(code: string, id: string) {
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
      const known = new Set(
        shots.map((entry) => `${entry.playerId ?? id}:${entry.round.toString()}`),
      );
      const added = state.players
        .map((player) => archiveRound(state, player.id, player.id === id ? draftOrigin : undefined))
        .filter(
          (entry): entry is ArchivedShot =>
            entry !== undefined && !known.has(`${entry.playerId ?? id}:${entry.round.toString()}`),
        );
      if (added.length === 0) return;
      shots = [...shots, ...added].sort((a, b) => a.round - b.round);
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

function globeShot(
  round: number,
  origin: Place,
  target: Place,
  score: number,
  result?: PhysicalResult,
): MatchGlobeShot {
  return {
    round,
    origin: origin.point,
    originName: origin.name,
    target: target.point,
    targetName: target.name,
    score,
    mode: result?.mode,
    trajectory: result?.status === "no-shot" ? undefined : result?.trajectory,
  };
}

export function rebuildArchivedShot(entry: ArchivedShot): MatchGlobeShot | undefined {
  const origin = resolveOrigin(entry.originId);
  const target = resolveOrigin(entry.targetId);
  if (!origin || !target) return;
  const simulated = entry.launch
    ? reconstructRoomShot(entry.launch, origin, target, entry.tolerance)
    : null;
  return globeShot(entry.round, origin, target, entry.score, simulated?.adjusted);
}
