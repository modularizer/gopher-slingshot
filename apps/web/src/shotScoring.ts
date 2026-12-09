/** Score one launch from an origin to a target: the single scorer rooms and recaps both use. */
import { simulateWithTolerance, type ScoringRule } from "@gopher/engine";
import { resolveOrigin } from "./launchOrigins";
import { launchers } from "./locations";
import type { ShotCommand } from "./room";
import { shotEnvironment } from "./terrain";

export interface ShotOutcome {
  /** Score with the room's aim tolerance applied. */
  score: number;
  /** Score of the shot exactly as aimed, before any tolerance. */
  rawScore: number;
  longRouteBonus?: number;
  status: string;
  /** Distance the tolerance-adjusted flight misses the target by, in metres. */
  missMeters: number | null;
}

/** The outcome of a launch, or null when the launcher, origin or target is not known. */
export function scoreShot(
  originId: string,
  targetId: string,
  launch: ShotCommand,
  toleranceDegrees: number,
  scoringRule?: ScoringRule,
): ShotOutcome | null {
  const launcher = launchers.find((item) => item.id === launch.launcherId);
  const origin = resolveOrigin(originId);
  const target = resolveOrigin(targetId);
  if (!launcher || !origin || !target) return null;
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
      aerodynamics: { ballisticCoefficientKgPerM2: launcher.ballisticCoefficient },
    },
    toleranceDegrees,
    { ...shotEnvironment, scoringRule },
  );
  return {
    score: answer.adjusted.score,
    rawScore: answer.raw.score,
    ...(answer.adjusted.longRouteBonus && { longRouteBonus: answer.adjusted.longRouteBonus }),
    status: answer.adjusted.status,
    missMeters: answer.adjusted.missMeters,
  };
}
