/** Only established, public group labels can be shared; no custom targets or shot locations. */
import { modes } from "../locations";

export const ratingSections = ["game", "distance", "type", "hemisphere", "continent"] as const;
export type RatingSection = (typeof ratingSections)[number];
export type SharedCategory = readonly [key: string, rating: number, shots: number];

const allowed: Record<RatingSection, ReadonlySet<string>> = {
  game: new Set(["Trivia", ...modes.map(({ name }) => name)]),
  distance: new Set(["Short", "Medium", "Medium-long", "Long"]),
  type: new Set(["Launch", "Dig"]),
  hemisphere: new Set(["Northern", "Southern", "Eastern", "Western", "Equator", "On a meridian"]),
  continent: new Set([
    "Africa",
    "Asia",
    "Europe",
    "North America",
    "South America",
    "Oceania",
    "Antarctica",
  ]),
};
export const maxSharedCategories = 48;
export const categoryShotMinimum = 10;
export const peerAverageMinimum = 3;
export const categoryPeerMinimum = 8;

export function ratingCategoryKey(section: string, label: string): string | undefined {
  const group = ratingSections.find((candidate) => candidate === section);
  return group && allowed[group].has(label) ? group + ":" + label : undefined;
}

function validKey(key: unknown): key is string {
  if (typeof key !== "string" || key.length > 100) return false;
  const split = key.indexOf(":");
  return ratingCategoryKey(key.slice(0, split), key.slice(split + 1)) === key;
}

function ratingInteger(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function validateCategory(row: unknown): SharedCategory | undefined {
  if (!Array.isArray(row) || row.length !== 3) return;
  const items: unknown[] = row;
  const [key, rating, shots] = items;
  if (
    validKey(key) &&
    ratingInteger(rating, 0, 1000) &&
    ratingInteger(shots, categoryShotMinimum, 100_000) &&
    shots % 5 === 0
  )
    return [key, rating, shots];
  return undefined;
}

export function decodeCategories(value: unknown): SharedCategory[] | undefined {
  if (!Array.isArray(value) || value.length > maxSharedCategories) return;
  const result = new Map<string, SharedCategory>();
  for (const row of value) {
    const category = validateCategory(row);
    if (category && !result.has(category[0])) result.set(category[0], category);
  }
  return result.size ? [...result.values()] : undefined;
}

type Breakdown = Readonly<
  Record<
    RatingSection,
    Readonly<
      Record<
        string,
        {
          averageQuality: number | null;
          shots: number;
        }
      >
    >
  >
>;

export function collectCategories(progress: Breakdown): SharedCategory[] {
  const buckets: SharedCategory[] = [];
  for (const section of ratingSections) {
    for (const [label, row] of Object.entries(progress[section])) {
      const key = ratingCategoryKey(section, label);
      if (key && row.averageQuality !== null && row.shots >= categoryShotMinimum)
        buckets.push([
          key,
          Math.round(row.averageQuality),
          Math.min(100_000, Math.floor(row.shots / 5) * 5),
        ]);
    }
  }
  return buckets
    .sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0]))
    .slice(0, maxSharedCategories);
}
