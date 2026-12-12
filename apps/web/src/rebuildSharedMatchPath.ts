/** Narrow reconstructed archives to an inexpensive path for the shared globe. */
import type { MatchGlobeShot } from "./matchGlobeScene";
import { rebuildArchivedShot } from "./matchReplay";
import { simplifySharedPath, type SharedPathJob } from "./sharedMatchPaths";

export function rebuildSharedPath(job: SharedPathJob): MatchGlobeShot | undefined {
  try {
    const shot = rebuildArchivedShot(job.entry);
    if (!shot) return;
    const trajectory = job.landingOnly ? undefined : shot.trajectory;
    if (!shot.landing && (!trajectory || trajectory.length < 2)) return;
    return {
      ...shot,
      trajectory: trajectory ? simplifySharedPath(trajectory) : undefined,
      playerId: job.playerId,
      color: job.color,
      local: job.local,
    };
  } catch {
    // One unavailable legacy entry should never hide the other trajectories.
    return;
  }
}
