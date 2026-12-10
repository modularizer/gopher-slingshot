/** Score one launch from an origin to a target: the single scorer rooms and recaps both use. */
import type { ScoringRule, TolerantResult } from "@gopher/engine";
import { resolveOrigin } from "./launchOrigins";
import { reconstructRoomShot } from "./roomShotReplay";
import type { ShotCommand } from "./room";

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

/** Reuse the replay engine and keep the resolved endpoints for the shooter's local record. */
export function resolveShot(
  originId: string,
  targetId: string,
  launch: ShotCommand,
  toleranceDegrees: number,
  scoringRule?: ScoringRule,
) {
  const origin = resolveOrigin(originId);
  const target = resolveOrigin(targetId);
  if (!origin || !target) return null;
  const simulation = reconstructRoomShot(launch, origin, target, toleranceDegrees, scoringRule);
  return simulation && { origin, target, simulation };
}

export function shotOutcome(answer: TolerantResult): ShotOutcome {
  return {
    score: answer.adjusted.score,
    rawScore: answer.raw.score,
    ...(answer.adjusted.longRouteBonus && { longRouteBonus: answer.adjusted.longRouteBonus }),
    status: answer.adjusted.status,
    missMeters: answer.adjusted.missMeters,
  };
}

/** Summary sent to peers and used in shared recaps; no extra GPS data is added to it. */
export function scoreShot(
  originId: string,
  targetId: string,
  launch: ShotCommand,
  toleranceDegrees: number,
  scoringRule?: ScoringRule,
): ShotOutcome | null {
  const resolved = resolveShot(originId, targetId, launch, toleranceDegrees, scoringRule);
  return resolved && shotOutcome(resolved.simulation);
}
