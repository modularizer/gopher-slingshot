/** Recompute a recap's scores from its raw shots, and check what the link claims about itself. */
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
}

export interface RecapReport {
  rows: RecapRow[];
  /** Sum of tolerance-adjusted round scores. */
  total: number;
  /** Sum of scores for the shots exactly as aimed, before tolerance. */
  rawTotal: number;
  /** `verified`: the rounds are exactly that day's course. `mismatch`: the link says daily but they are not. */
  daily: "verified" | "mismatch" | "none";
  /** True when the bundled places have changed since the link was made, so scores may differ. */
  placesChanged: boolean;
}

const placeOf = (id: string): Place | undefined => placeById(id) ?? featuredOrigin(id);

function dailyStatus(recap: Recap): RecapReport["daily"] {
  if (!recap.daily) return "none";
  return playsDaily(recap.daily, recap.shots) ? "verified" : "mismatch";
}

/** Every score here is computed now with the shared engine; none is read from the link. */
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
    };
  });
  const sum = (pick: (outcome: ShotOutcome) => number): number =>
    rows.reduce((total, { outcome }) => total + (outcome ? pick(outcome) : 0), 0);
  return {
    rows,
    total: sum(({ score }) => score),
    rawTotal: sum(({ rawScore }) => rawScore),
    daily: dailyStatus(recap),
    placesChanged: placesChecksum(recap.shots) !== recap.checksum,
  };
}
