/** Durable, browser-only snapshots of shots fired on this device. */
import { aimAt, groundTrackMeters, type PhysicalResult } from "@gopher/engine";
import type { RoomState } from "./room";
import type { resolveShot } from "./shotScoring";
import type { RoundScore } from "./room";

import { appendShot, localShotKeyPrefix } from "./playerProgress/historyDb";

export { localShotKeyPrefix } from "./playerProgress/historyDb";

function pathEnd(result: PhysicalResult) {
  const end = result.landing ?? result.trajectory.at(-1)?.position ?? result.start;
  const distanceMeters =
    result.mode === "tunnel"
      ? aimAt(result.start, end).distanceMeters
      : groundTrackMeters(result.trajectory);
  return {
    end,
    landing: result.landing,
    distanceMeters,
    missMeters: result.missMeters,
    status: result.status,
    score: result.score,
  };
}

type ShotDetails = NonNullable<ReturnType<typeof resolveShot>> & { scored: RoundScore };

export function localShotSnapshot(state: RoomState, details: ShotDetails, at = Date.now()) {
  const { origin, target, scored, simulation } = details;
  const { azimuthDeg, elevationDeg, launcherId, power } = scored.launch;
  return {
    at,
    game: {
      room: state.code,
      match: state.matchSerial,
      id: state.matchId,
      daily: state.dailyCourse !== undefined,
      modeId: state.modeId,
      seed: state.matchSeed,
      round: state.round + 1,
    },
    origin: { id: origin.id, name: origin.name, point: simulation.raw.start },
    target: { id: target.id, name: target.name, point: target.point },
    shot: { launcherId, azimuthDeg, elevationDeg, power, mode: simulation.raw.mode },
    raw: pathEnd(simulation.raw),
    scored: {
      ...pathEnd(simulation.adjusted),
      score: scored.score,
      azimuthDeg: simulation.adjustedLaunch.azimuthDeg,
      elevationDeg: simulation.adjustedLaunch.elevationDeg,
    },
    scoringRule: state.scoringRule ?? null,
    toleranceDeg: state.toleranceDegrees,
  };
}

/** Never block a shot if site storage is full, missing, or disabled. */
export function recordLocalShot(state: RoomState, details: ShotDetails, at: number): void {
  const key =
    localShotKeyPrefix +
    JSON.stringify([
      state.code,
      state.hostId,
      state.matchSerial ?? state.targetIds,
      state.matchSeed,
      details.scored.playerId,
      state.round,
      at,
    ]);
  const payload = JSON.stringify(localShotSnapshot(state, details, at));
  void appendShot(key, payload).catch(() => {
    // Legacy storage below is independent of IndexedDB.
  });
  try {
    globalThis.localStorage.setItem(key, payload);
  } catch {
    // The IndexedDB copy may still succeed; gameplay never depends on storage.
  }
}
