/** Recreate a submitted trajectory with the same terrain and physics used when scoring. */
import { simulateWithTolerance, type TolerantResult, type ScoringRule } from "@gopher/engine";
import { launchers, type Place } from "./locations";
import { shotEnvironment } from "./terrain";
import type { ShotCommand } from "./room";

/** Rebuild the authoritative path for results and match review. */
export function reconstructRoomShot(
  launch: ShotCommand,
  origin: Place,
  target: Place,
  tolerance: number,
  scoringRule?: ScoringRule,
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
    { ...shotEnvironment, scoringRule },
  );
}
