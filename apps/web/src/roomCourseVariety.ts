/** Choose an ordinary seed with varied geography without changing how any seed is played. */
import { surfaceDistanceMeters, type GeoPoint } from "@gopher/engine";
import { customOriginSetPrefix, customPlacePrefix } from "./customPlaces";
import { resolveOrigin } from "./launchOrigins";
import { dailySeed } from "./lobbyCourse";
import type { RoomState } from "./room";
import { prepareCourse, type MatchPlan } from "./roomCoursePlan";
import { currentTriviaCategory } from "./places/triviaCategories";
import { citiesMixId, worldMixId } from "./places/worldMix";
import { seededRandom } from "./seededRandom";

const worldCourses = new Set([
  "world",
  worldMixId,
  citiesMixId,
  "trivia",
  "wonders",
  "cities",
  "capitals",
  "parliaments",
  "mountains",
  "lakes",
  "beaches",
  "vacations",
  "libraries",
  "parks",
  "themeparks",
  "ancient",
  "castles",
  "towers",
  "bridges",
]);
const usCourses = new Set(["usa", "capitols"]);

/** A finite budget even when repeated targets or nearby shots are unavoidable. */
export const varietySamples = 32;
const unrestrictedChance = 1 / 128;

function distancePreference(meters: number, preferred: number): number {
  const ratio = meters / preferred;
  // Nearby pairs get much lower, but nonzero, weight. The long-distance bonus saturates quickly.
  return ratio < 1 ? -9 * (1 - ratio) : Math.min(0.18, (ratio - 1) * 0.09);
}

function rate(
  plan: MatchPlan,
  originMeters: number,
  targetMeters: number,
  local?: GeoPoint,
): number {
  const seen: GeoPoint[] = [];
  let weight = 0;
  for (const [index, targetId] of plan.targetIds.entries()) {
    const target = resolveOrigin(targetId)?.point;
    const originId = plan.originIds[index];
    if (!target) continue;
    const origin = local ?? (originId === undefined ? undefined : resolveOrigin(originId)?.point);
    if (origin) weight += distancePreference(surfaceDistanceMeters(origin, target), originMeters);
    for (const prior of seen)
      weight += distancePreference(surfaceDistanceMeters(prior, target), targetMeters);
    seen.push(target);
  }
  return weight;
}

function weightedSeed(
  seed: number,
  sample: () => number,
  qualityOf: (candidate: number) => number,
): number {
  const options = Array.from({ length: varietySamples }, (_, index) => {
    const candidate = index === 0 ? seed : Math.floor(sample() * 0x1_0000_0000);
    return { seed: candidate, quality: qualityOf(candidate) };
  });
  const best = Math.max(...options.map(({ quality }) => quality));
  const weights = options.map(({ quality }) => Math.exp(quality - best));
  let draw = sample() * weights.reduce((total, weight) => total + weight, 0);
  for (const [index, weight] of weights.entries()) {
    draw -= weight;
    if (draw < 0) return options[index]?.seed ?? seed;
  }
  return options.at(-1)?.seed ?? seed;
}

function varietyDistance(state: RoomState): { origin: number; target: number } | undefined {
  if (
    [customOriginSetPrefix, customPlacePrefix].some((prefix) => state.originId.startsWith(prefix))
  )
    return undefined;
  if (worldCourses.has(state.modeId) || currentTriviaCategory(state.modeId))
    return { origin: 1_500_000, target: 1_000_000 };
  if (usCourses.has(state.modeId)) return { origin: 800_000, target: 500_000 };
  return undefined;
}

function originPoint(id?: string): GeoPoint | undefined {
  return id === undefined ? undefined : resolveOrigin(id)?.point;
}

/** sample() supplies independent entropy in production; injection keeps tests repeatable. */
export function randomizedCourseSeed(
  state: RoomState | undefined,
  entropy: number,
  sample = seededRandom(entropy ^ 0x0d53af61),
  soloOriginId?: string,
): number {
  const seed = entropy >>> 0;
  if (state?.phase !== "lobby") return seed;
  const daily = dailySeed(state.dailyCourse);
  if (daily !== undefined) return daily;
  const meters = varietyDistance(state);
  if (!meters || sample() < unrestrictedChance) return seed;
  const plan = prepareCourse(state);
  if (!plan) return seed;
  const local = state.allowPlayerOrigins ? originPoint(soloOriginId) : undefined;
  return weightedSeed(seed, sample, (candidate) =>
    rate(plan(candidate), meters.origin, meters.target, local),
  );
}
