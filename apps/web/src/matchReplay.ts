/** Rebuild a saved shot only when someone opens the final match globe. */
import { approximateGlobePath } from "./approximateGlobePath";
import type { PhysicalResult } from "@gopher/engine";
import type { MatchGlobeShot } from "./MatchGlobe";
import type { Place } from "./locations";
import type { ArchivedShot } from "./matchHistory";
import { resolveOrigin } from "./launchOrigins";
import { reconstructRoomShot } from "./roomShotReplay";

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
    landing: result?.landing,
    trajectory: result?.status === "no-shot" ? undefined : result?.trajectory,
  };
}

/** Convert an archived shot to the globe model with its recorded trajectory. */
export function rebuildArchivedShot(entry: ArchivedShot): MatchGlobeShot | undefined {
  const origin = resolveOrigin(entry.originId);
  const target = resolveOrigin(entry.targetId);
  if (!origin || !target) return;
  if (entry.publicShot) {
    const { landing, originName } = entry.publicShot;
    return {
      ...globeShot(entry.round, origin, target, entry.score),
      originName,
      approximate: true,
      landing,
      trajectory: landing ? approximateGlobePath(origin.point, landing) : undefined,
    };
  }
  const simulated = entry.launch
    ? reconstructRoomShot(entry.launch, origin, target, entry.tolerance, entry.scoringRule)
    : null;
  return globeShot(entry.round, origin, target, entry.score, simulated?.adjusted);
}
