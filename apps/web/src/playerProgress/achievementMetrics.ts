/** Additional challenge evidence derived once per journal scan, never from lobby-adjusted scores. */
import { triviaCategories, mixedTriviaId } from "../places/triviaCategories";
import { placeById } from "../places/catalog";
import type { MeasuredShot } from "./measure";
import { shotRange } from "./summarize";

const dayMs = 86_400_000;
const triviaPacks = new Set(
  triviaCategories.map(({ id }) => id).filter((id) => id !== mixedTriviaId),
);
type FeaturedCourse = "wonders" | "beaches" | "mountains" | "stadiums";

function nearTarget(shot: MeasuredShot, fraction: number): boolean {
  return (
    shot.targetMeters >= 1 &&
    shot.missMeters !== null &&
    shot.missMeters <= shot.targetMeters * fraction
  );
}

function nearDistance(shot: MeasuredShot): boolean {
  return (
    shot.intendedMeters >= 1 &&
    shot.firedMeters !== null &&
    Math.abs(shot.firedMeters - shot.intendedMeters) <= shot.intendedMeters * 0.05
  );
}

function longestRun(days: ReadonlySet<number>): number {
  let best = 0;
  for (const day of days) {
    if (days.has(day - 1)) continue;
    let n = 1;
    while (days.has(day + n)) n++;
    best = Math.max(best, n);
  }
  return best;
}

function collectPlace(
  shot: MeasuredShot,
  places: Set<string>,
  hemispheres: Set<number>,
  venues: Record<FeaturedCourse, Set<string>>,
): void {
  if (!placeById(shot.targetId)) return;
  places.add(shot.targetId);
  if (shot.latitudeDeg !== 0) hemispheres.add(Math.sign(shot.latitudeDeg));
  if (!shot.modeId || shot.daily) return;
  const group = venues[shot.modeId as FeaturedCourse];
  if (group instanceof Set) group.add(shot.targetId);
}

function scoreEvidence(
  shot: MeasuredShot,
  accuracy: {
    angles: number;
    distance: number;
    digsClose: number;
    flightsClose: number;
    triple: number;
  },
): void {
  const angle = shot.angleErrorDeg !== null && shot.angleErrorDeg <= 3;
  const distance = nearDistance(shot);
  if (angle) accuracy.angles++;
  if (distance) accuracy.distance++;
  if (nearTarget(shot, 0.03)) {
    if (shot.mode === "tunnel") accuracy.digsClose++;
    else accuracy.flightsClose++;
  }
  if (angle && distance && nearTarget(shot, 0.02)) accuracy.triple++;
}

function recordPlayDate(shot: MeasuredShot, days: Set<number>, categories: Set<string>): void {
  if (shot.daily) {
    if (Number.isFinite(shot.at) && shot.at > 0) days.add(Math.floor(shot.at / dayMs));
    return;
  }
  if (shot.modeId && triviaPacks.has(shot.modeId)) categories.add(shot.modeId);
}

export function extraAchievementMetrics(shots: readonly MeasuredShot[]) {
  const places = new Set<string>();
  const hemispheres = new Set<number>();
  const ranges = new Set<string>();
  const days = new Set<number>();
  const categories = new Set<string>();
  const venues = {
    wonders: new Set<string>(),
    beaches: new Set<string>(),
    mountains: new Set<string>(),
    stadiums: new Set<string>(),
  };
  const accuracy = { angles: 0, distance: 0, digsClose: 0, flightsClose: 0, triple: 0 };
  let digs = 0;
  let triviaClose = 0;
  for (const shot of shots) {
    if (shot.mode === "tunnel") digs++;
    recordPlayDate(shot, days, categories);
    if (shot.missMeters === null || shot.firedMeters === null) continue;
    if (shot.modeId?.startsWith("trivia") && nearTarget(shot, 0.1)) triviaClose++;
    collectPlace(shot, places, hemispheres, venues);
    ranges.add(shotRange(shot.targetMeters));
    scoreEvidence(shot, accuracy);
  }
  return {
    ...accuracy,
    shots: shots.length,
    flights: shots.length - digs,
    digs,
    dailyDays: days.size,
    dailyStreak: longestRun(days),
    triviaPacks: categories.size,
    triviaClose,
    places: places.size,
    hemispheres: hemispheres.size,
    ranges: ranges.size,
    wonders: venues.wonders.size,
    beaches: venues.beaches.size,
    mountains: venues.mountains.size,
    stadiums: venues.stadiums.size,
  };
}
