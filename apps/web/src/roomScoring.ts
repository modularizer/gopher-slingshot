/** Validate and score one submitted shot for a casual room round. */
import { simulateWithTolerance } from "@gopher/engine";
import { launchers } from "./locations";
import { resolveOrigin } from "./launchOrigins";
import { normalizeRoomLaunch, roomShotOrigin } from "./roomOrigins";
import { shotEnvironment } from "./terrain";
import type { RoomState, RoundScore, ShotCommand } from "./room";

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
