/** Prepare a bounded, privacy-preserving view of this device's recorded match shots. */
import type { TrajectorySample } from "@gopher/engine";
import type { MatchGlobeShot } from "./matchGlobeScene";
import type { ArchivedShot } from "./matchHistory";
import { usesLandingOverview } from "./globeOverview";
import { roomCapacity } from "./roomCostumes";

export const maxMatchEntries = 10 * roomCapacity;
const maxPathPoints = 96;

export interface SharedPathJob {
  entry: ArchivedShot;
  playerId: string | undefined;
  color: string | undefined;
  local: boolean;
  landingOnly?: true;
}

export interface SharedPathBatch {
  shots: MatchGlobeShot[];
  processed: number;
}

export function archivePlayerId(entry: ArchivedShot, localId: string | undefined) {
  // Older entries were this browser's own shots and did not have a player id.
  return entry.playerId ?? localId;
}

export function sharedPathJobs(
  archive: readonly ArchivedShot[],
  localId: string | undefined,
  colors: ReadonlyMap<string, string>,
): SharedPathJob[] {
  const jobs: SharedPathJob[] = [];
  const known = new Set<string>();
  for (const entry of archive) {
    if (!entry.launch) continue;
    const playerId = archivePlayerId(entry, localId);
    const key = JSON.stringify([playerId, entry.round]);
    if (known.has(key)) continue;
    known.add(key);
    const local = localId !== undefined && playerId === localId;
    jobs.push({ entry, playerId, local, color: playerId ? colors.get(playerId) : undefined });
    if (jobs.length >= maxMatchEntries) break;
  }
  // Surface the viewer's routes earliest without changing their colors or identities.
  return jobs.sort((a, b) => Number(b.local) - Number(a.local));
}

export function simplifySharedPath(path: readonly TrajectorySample[]): readonly TrajectorySample[] {
  if (path.length <= maxPathPoints) return path;
  const end = path.length - 1;
  let apex = 0;
  let floor = 0;
  for (const [i, sample] of path.entries()) {
    if (sample.position.heightMeters > (path[apex]?.position.heightMeters ?? 0)) apex = i;
    if (sample.position.heightMeters < (path[floor]?.position.heightMeters ?? 0)) floor = i;
  }
  const chosen = new Set([apex, floor]);
  for (let i = 0; i < maxPathPoints - 2; i++)
    chosen.add(Math.round((i * end) / (maxPathPoints - 3)));
  return Array.from(chosen)
    .sort((a, b) => a - b)
    .flatMap((i) => path[i] ?? []);
}

export function sharedGlobePlan(jobs: readonly SharedPathJob[]) {
  const dots = usesLandingOverview(jobs.map(({ playerId }) => playerId));
  return {
    dots,
    overview: jobs.map((job) =>
      dots && !job.local ? { ...job, landingOnly: true as const } : job,
    ),
  };
}

export function playerOverlayJobs(jobs: readonly SharedPathJob[], playerId: string | undefined) {
  if (!playerId) return [];
  return jobs.filter((job) => job.playerId === playerId && !job.local);
}
