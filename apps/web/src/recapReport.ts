/** Reconstruct shots for display; shared scores are snapshots, not authenticated results. */
import { featuredOrigin } from "./featuredOrigins";
import { launchers, placeById, type Place } from "./locations";
import { playsDaily } from "./dailyCourse";
import { placesChecksum, type Recap } from "./recapLink";
import { scoreShot, type ShotOutcome } from "./shotScoring";

export interface RecapRow {
  round: number;
  target: Place | undefined;
  origin: Place | undefined;
  launcherName: string | undefined;
  /** Undefined for a turn that passed with no shot. */
  outcome: ShotOutcome | undefined;
  score: number;
}

export interface RecapReport {
  rows: RecapRow[];
  /** Display total: preserved from the sender, or recomputed for a legacy link. */
  total: number;
  /** Sum of scores for the shots exactly as aimed, before tolerance. */
  rawTotal: number;
  scoreSource: "shared" | "recomputed";
  /** `verified`: the rounds match that day's course; never verifies shared scores. `mismatch`: the link says daily but they are not. */
  daily: "verified" | "mismatch" | "none";
  /** True when the bundled places have changed since the link was made, so scores may differ. */
  placesChanged: boolean;
}

const placeOf = (id: string): Place | undefined => placeById(id) ?? featuredOrigin(id);

function dailyStatus(recap: Recap): RecapReport["daily"] {
  if (!recap.daily) return "none";
  return playsDaily(recap.daily, recap.shots) ? "verified" : "mismatch";
}

/** Score snapshots never affect the reconstructed shot or the daily course check. */
export function recapReport(recap: Recap): RecapReport {
  const rows = recap.shots.map(({ targetId, originId, launch }, index): RecapRow => {
    const outcome = launch
      ? scoreShot(originId, targetId, { ...launch }, recap.tolerance, recap.scoringRule)
      : undefined;
    return {
      round: index + 1,
      target: placeOf(targetId),
      origin: placeOf(originId),
      launcherName: launchers.find(({ id }) => id === launch?.launcherId)?.name,
      outcome: outcome ?? undefined,
      score: recap.sharedScores?.rounds[index] ?? outcome?.score ?? 0,
    };
  });
  const sum = (pick: (outcome: ShotOutcome) => number): number =>
    rows.reduce((total, { outcome }) => total + (outcome ? pick(outcome) : 0), 0);
  return {
    rows,
    total: recap.sharedScores?.total ?? sum(({ score }) => score),
    scoreSource: recap.sharedScores ? "shared" : "recomputed",
    rawTotal: sum(({ rawScore }) => rawScore),
    daily: dailyStatus(recap),
    placesChanged: placesChecksum(recap.shots) !== recap.checksum,
  };
}
