/** Validate and score one submitted shot for a casual room round. */
import { simulateWithTolerance } from "@gopher/engine";
import { launchers } from "./locations";
import { resolveOrigin } from "./launchOrigins";
import { normalizeRoomLaunch, roomShotOrigin } from "./roomOrigins";
import { shotEnvironment } from "./terrain";
import {
  submitScored,
  validSubmission,
  type RoomState,
  type RoundScore,
  type ShotCommand,
} from "./room";
import type { RoomConnection } from "./roomConnection";
import { expireRoomTurn } from "./roomTurn";

export function scoreSubmission(
  state: RoomState,
  id: string,
  launch: ShotCommand,
): RoundScore | null {
  const player = state.players.find((p) => p.id === id);
  const launcher = launchers.find((item) => item.id === launch.launcherId);
  const origin = resolveOrigin(roomShotOrigin(state, launch));
  const target = resolveOrigin(state.targetIds[state.round] ?? "");
  if (!player || player.spectator || !launcher || !origin || !target) return null;
  const answer = simulateWithTolerance(
    origin.point,
    target.point,
    {
      azimuthDeg: launch.azimuthDeg,
      elevationDeg: launch.elevationDeg,
      power: launch.power,
      maxSpeedMetersPerSecond: launcher.maxSpeed,
      maxTunnelMeters: launcher.range,
      completeTunnel: true,
      aerodynamics: {
        ballisticCoefficientKgPerM2: launcher.ballisticCoefficient,
      },
    },
    state.toleranceDegrees,
    shotEnvironment,
  );
  return {
    playerId: id,
    score: answer.adjusted.score,
    rawScore: answer.raw.score,
    status: answer.adjusted.status,
    missMeters: answer.adjusted.missMeters,
    launch: normalizeRoomLaunch(state, launch),
  };
}

/** Score and apply a raw command with the shared deterministic engine. */
export function submitRoom(
  state: RoomState,
  id: string,
  launch: ShotCommand,
  round: number,
  now = Date.now(),
): RoomState {
  const active = expireRoomTurn(state, now);
  if (active !== state) return active;
  if (!validSubmission(state, id, launch, round)) return state;
  const scored = scoreSubmission(state, id, launch);
  return scored ? submitScored(state, scored, round, now) : state;
}

/** This player's device scores the shot and peers accept the result. */
export function sendScoredShot(
  connection: RoomConnection | null,
  state: RoomState,
  id: string,
  launch: ShotCommand,
): boolean {
  if (!connection) return false;
  const scored = scoreSubmission(state, id, launch);
  if (!scored) return false;
  connection.send({ kind: "shot", round: state.round, scored });
  return true;
}
