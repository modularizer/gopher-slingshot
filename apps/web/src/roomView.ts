/** Derived room presentation data with read-only score replay. */
import { simulateWithTolerance } from "@gopher/engine";
import type { TolerantResult } from "@gopher/engine";
import { launchers } from "./locations";
import { shotEnvironment } from "./terrain";
import { resolveOrigin } from "./launchOrigins";
import { roomShotOrigin } from "./roomOrigins";
import type { Place } from "./locations";
import type { RoomPlayer, RoomState, ShotCommand } from "./room";

export interface RoomView {
  me: RoomPlayer | undefined;
  target: Place | undefined;
  origin: Place | undefined;
  revealed: TolerantResult | null;
  myShotSent: boolean;
  showResults: boolean;
}
export function reconstructRoomShot(
  launch: ShotCommand,
  origin: Place,
  target: Place,
  tolerance: number,
): TolerantResult | null {
  const launcher = launchers.find((candidate) => candidate.id === launch.launcherId);
  if (!launcher) return null;
  return simulateWithTolerance(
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
    tolerance,
    shotEnvironment,
  );
}
/** The place the current round aims at. */
function roundTarget(state: RoomState): Place | undefined {
  return resolveOrigin(state.targetIds[state.round] ?? "");
}
export function roomView(
  state: RoomState,
  id: string,
  submittedRound: number | null,
  currentOrigin?: string,
): RoomView {
  const me = state.players.find((player) => player.id === id);
  const target = roundTarget(state);
  const booked = state.results.find(({ playerId }) => playerId === id)?.launch;
  const origin = resolveOrigin(roomShotOrigin(state, booked, currentOrigin));
  return {
    me,
    target,
    origin,
    revealed:
      booked && origin && target
        ? reconstructRoomShot(booked, origin, target, state.toleranceDegrees)
        : null,
    myShotSent: (me?.submitted ?? false) || submittedRound === state.round,
    showResults: state.phase === "reveal" || state.phase === "complete" || !state.blind,
  };
}
