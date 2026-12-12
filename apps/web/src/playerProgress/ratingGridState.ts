/** Compact rating deltas and bounded anti-entropy for the cross-room grid. */
import { decodeRating, encodeRating, type RatingSample } from "./peerRatings";

import { readRatingDetails, type RatingDetails } from "./ratingDetails";

export const gridRatingPrefix = "gopher-rating-grid-v1:";
const maxRecords = 256;
const windowBytes = 95_000;
const period = 5 * 60_000;
const age = (28 * 86_400_000) / period;

/** One publisher's newest self-reported score, rounded to a five-minute revision. */
export interface RatingPublication {
  period: number;
  rating: RatingSample;
  details?: RatingDetails;
}
export const ratingPeriod = (now: number): number => Math.floor(now / period);
export const ratingPeriodTime = (value: number): number => value * period;

export function encodeGridRatings(rows: readonly RatingPublication[]): string {
  return (
    gridRatingPrefix +
    JSON.stringify(
      rows.map(({ period: at, rating, details }) => [at, encodeRating(rating), details ?? null]),
    )
  );
}

/** One optional transmission stays below the link's 8 KiB queue budget. */
export function ratingPage(rows: readonly RatingPublication[], maxBytes = 7_680) {
  const utf8 = new TextEncoder();
  const body = [];
  let bytes = gridRatingPrefix.length + 2; // ASCII prefix and surrounding brackets.
  for (const row of rows) {
    const item = JSON.stringify([row.period, encodeRating(row.rating), row.details ?? null]);
    bytes += utf8.encode(item).length + Number(body.length > 0);
    if (bytes > maxBytes) break;
    body.push(item);
  }
  return { count: body.length, message: gridRatingPrefix + "[" + body.join(",") + "]" };
}

export function decodeGridRatings(raw: unknown, now: number): RatingPublication[] {
  if (typeof raw !== "string" || raw.length > windowBytes || !raw.startsWith(gridRatingPrefix))
    return [];
  try {
    const value: unknown = JSON.parse(raw.slice(gridRatingPrefix.length));
    if (!Array.isArray(value) || value.length > maxRecords) return [];
    return value.flatMap((row: unknown) => decodeRow(row, ratingPeriod(now)));
  } catch {
    return [];
  }
}

function decodeRow(row: unknown, current: number): RatingPublication[] {
  if (!Array.isArray(row) || ![2, 3].includes(row.length)) return [];
  const at: unknown = row[0];
  const rating = decodeRating(row[1]);
  if (
    typeof at !== "number" ||
    !Number.isSafeInteger(at) ||
    at < current - age ||
    at > current + 1 ||
    !rating
  )
    return [];
  const details = readRatingDetails(row[2]);
  return [{ period: at, rating, ...(details && { details }) }];
}

const detailWeight = ({ details }: RatingPublication): number =>
  details ? 1 + (details.categories?.length ?? 0) : 0;

function newer(a: RatingPublication, b: RatingPublication): boolean {
  return (
    a.period > b.period ||
    (a.period === b.period &&
      (a.rating.shots > b.rating.shots ||
        (a.rating.shots === b.rating.shots &&
          (a.rating.rating > b.rating.rating ||
            (a.rating.rating === b.rating.rating && detailWeight(a) > detailWeight(b))))))
  );
}

/** Recent data travels immediately. Fixed-priority sample repair does not depend on arrival order. */
export class RatingGridState {
  private readonly rows = new Map<string, RatingPublication>();
  // A wider replay window than the sample prevents gossip loops on excluded IDs.
  private readonly recent = new Map<string, RatingPublication>();
  private own?: RatingPublication;

  publish(row: RatingPublication): RatingPublication[] {
    this.own = row;
    return this.merge([row]);
  }

  merge(rows: readonly RatingPublication[]): RatingPublication[] {
    const delta: RatingPublication[] = [];
    for (const row of rows) {
      const id = row.rating.profile;
      if (id === this.own?.rating.profile && row !== this.own) continue;
      const seen = this.recent.get(id) ?? this.rows.get(id);
      if (seen && !newer(row, seen)) continue;
      this.recent.delete(id);
      this.recent.set(id, row);
      this.rows.set(id, row);
      delta.push(row);
    }
    this.trim();
    return delta;
  }

  private trim(): void {
    for (const key of this.recent.keys()) {
      if (this.recent.size <= maxRecords * 8) break;
      this.recent.delete(key);
    }
    if (this.rows.size > maxRecords - 1) {
      const overflow = [...this.rows.keys()].sort().slice(maxRecords - 1);
      for (const id of overflow) this.rows.delete(id);
    }
  }

  snapshot(now: number): RatingPublication[] {
    const limit = ratingPeriod(now) - age;
    for (const [id, row] of this.rows) if (row.period < limit) this.rows.delete(id);
    for (const [id, row] of this.recent) if (row.period < limit) this.recent.delete(id);
    return [
      ...[...this.rows.values()]
        .filter((row) => row.rating.profile !== this.own?.rating.profile)
        .sort((a, b) => a.rating.profile.localeCompare(b.rating.profile))
        .slice(0, maxRecords - 1),
      ...(this.own && this.own.period >= limit ? [this.own] : []),
    ];
  }
}
