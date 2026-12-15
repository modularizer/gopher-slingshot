/** Player-only progress and a re-computable, versioned first rating formula. */
import { customDestinationPrefix } from "../customPlaces";
import { eachPrefix, modes } from "../locations";
import { targetContinent } from "./targetContinent";
import type { MeasuredShot } from "./measure";

export const ratingVersion = 1;
const ratingScale = 1000;
export const establishedShots = 20;
const recentWindow = 20;

const credit = (error: number, half: number): number => 1 / (1 + (error / half) ** 2);

/** Accuracy is 45% landing miss, 30% aim angle and 25% range control. A non-landing scores zero. */
export function shotQuality(shot: MeasuredShot): number {
  if (shot.missMeters === null || shot.firedMeters === null) return 0;
  const miss = credit(shot.missMeters, Math.max(250, shot.targetMeters * 0.07));
  const angle = credit(shot.angleErrorDeg ?? 0, 15);
  const range = credit(
    Math.abs(shot.firedMeters - shot.intendedMeters),
    Math.max(250, shot.intendedMeters * 0.2),
  );
  return ratingScale * (miss * 0.45 + angle * 0.3 + range * 0.25);
}

/** Sample size affects confidence, never a bonus added to raw skill. */
export function confidence(shots: number): number {
  return shots / (shots + establishedShots);
}

export function shotRange(meters: number): string {
  if (meters < 100_000) return "Short";
  if (meters < 1_000_000) return "Medium";
  if (meters < 5_000_000) return "Medium-long";
  return "Long";
}

const mean = (values: number[]): number | null =>
  values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;

function summarizeGroup(shots: readonly MeasuredShot[]) {
  const quality = shots.map(shotQuality);
  const misses = shots.flatMap(({ missMeters }) => (missMeters === null ? [] : [missMeters]));
  const angles = shots.flatMap(({ angleErrorDeg }) =>
    angleErrorDeg === null ? [] : [angleErrorDeg],
  );
  const ranges = shots.flatMap(({ firedMeters, intendedMeters }) =>
    firedMeters === null ? [] : [Math.abs(firedMeters - intendedMeters)],
  );
  const best = quality.reduce((a, b) => Math.max(a, b), 0);
  return {
    shots: shots.length,
    landed: misses.length,
    averageMissMeters: mean(misses),
    closestMeters: misses.reduce<number | null>((a, b) => (a === null ? b : Math.min(a, b)), null),
    averageAngleDeg: mean(angles),
    averageRangeErrorMeters: mean(ranges),
    averageQuality: mean(quality),
    bestQuality: shots.length ? best : null,
    bestShot: misses.length ? shots[quality.indexOf(best)] : undefined,
  };
}

const courseNames = new Map(modes.map(({ id, name }) => [id, name]));
function courseLabel(modeId: string | undefined): string {
  if (!modeId) return "Older shots · game not saved";
  if (modeId === "trivia" || modeId.startsWith("trivia-")) return "Trivia";
  if (modeId.startsWith(customDestinationPrefix)) return "Custom places";
  if (modeId.startsWith(eachPrefix)) return "Everyone’s locations";
  return courseNames.get(modeId) ?? "Other games";
}

function group<T extends MeasuredShot>(shots: readonly T[], labels: (shot: T) => string[]) {
  const groups = new Map<string, MeasuredShot[]>();
  for (const shot of shots)
    for (const key of labels(shot)) {
      const existing = groups.get(key);
      if (existing) existing.push(shot);
      else groups.set(key, [shot]);
    }
  return Object.fromEntries(Array.from(groups, ([label, list]) => [label, summarizeGroup(list)]));
}

function hemispheres({ latitudeDeg, longitudeDeg }: MeasuredShot): string[] {
  const side =
    longitudeDeg === 0 || Math.abs(longitudeDeg) === 180
      ? "On a meridian"
      : longitudeDeg < 0
        ? "Western"
        : "Eastern";
  return [latitudeDeg === 0 ? "Equator" : latitudeDeg > 0 ? "Northern" : "Southern", side];
}

function mostPoints(shots: readonly MeasuredShot[]): MeasuredShot | undefined {
  let best: MeasuredShot | undefined;
  for (const shot of shots) {
    if (shot.officialScore !== undefined && shot.officialScore > (best?.officialScore ?? -1))
      best = shot;
  }
  return best;
}

/** Rebuild player metrics and recent trend from the same immutable accepted shots. */
export function playerProgress(input: readonly MeasuredShot[]) {
  const shots = [...input].sort((a, b) => b.at - a.at);
  const all = summarizeGroup(shots);
  const tagged = shots.map((shot) => ({
    ...shot,
    continent: targetContinent(shot.targetId),
  }));
  const recent = mean(shots.slice(0, recentWindow).map(shotQuality));
  const previous = mean(shots.slice(recentWindow, recentWindow * 2).map(shotQuality));
  return {
    all,
    bestScoringShot: mostPoints(shots),
    shots: tagged,
    recent,
    previous,
    confidence: confidence(all.shots),
    rating: all.averageQuality === null ? null : Math.round(all.averageQuality),
    game: group(shots, ({ modeId }) => [courseLabel(modeId)]),
    distance: group(shots, ({ targetMeters }) => [shotRange(targetMeters)]),
    hemisphere: group(shots, hemispheres),
    continent: group(tagged, ({ continent }) => [continent]),
    type: group(shots, ({ mode }) => [mode === "flight" ? "Launch" : "Dig"]),
  };
}
