/** Bounded peer calibration. Self-reported; never treated as official ranked data. */
import { confidence, establishedShots, ratingVersion } from "./summarize";
import {
  categoryPeerMinimum,
  categoryShotMinimum,
  peerAverageMinimum,
  ratingCategoryKey,
} from "./ratingCategories";
import { readRatingDetails, type RatingDetails } from "./ratingDetails";

export const ratingCacheKey = "gopher-rating-sample-v1";
const idKey = "gopher-rating-id-v1";
const maxProfiles = 256;
export const peerRatingsChanged = "gopher-rating-sample-changed";
const sampleDays = 28 * 86_400_000;
const minimumSample = 20;
const maxShotCount = 100_000;

export interface RatingSample {
  v: typeof ratingVersion;
  profile: string;
  shots: number;
  rating: number;
}
interface SeenRating extends RatingSample {
  seen: number;
  details?: RatingDetails;
}

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function valid(value: unknown): value is RatingSample {
  if (!value || typeof value !== "object") return false;
  if (!("v" in value) || value.v !== ratingVersion) return false;
  if (!("profile" in value) || !validProfile(value.profile)) return false;
  if (!("shots" in value) || !boundedInteger(value.shots, 1, maxShotCount)) return false;
  return "rating" in value && boundedInteger(value.rating, 0, 1000);
}

function validProfile(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
}

function boundedInteger(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function parse(value: string | null): unknown {
  try {
    return value === null ? undefined : JSON.parse(value);
  } catch {
    return undefined;
  }
}

const prefix = "gopher-rating:";
export const isRatingFrame = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith(prefix);
/** RTChat payload allows only the version, pseudonym, rating, and rounded shot count. */
export function encodeRating(sample: RatingSample): string {
  const { v, profile, shots, rating } = sample;
  return prefix + JSON.stringify({ v, profile, shots, rating });
}

export function decodeRating(message: unknown): RatingSample | undefined {
  if (typeof message !== "string" || message.length > 180 || !message.startsWith(prefix))
    return undefined;
  const value = parse(message.slice(prefix.length));
  if (!valid(value)) return undefined;
  const { v, profile, shots, rating } = value;
  return { v, profile, shots, rating };
}

export function ownRating(rating: number | null, shots: number): RatingSample | undefined {
  if (shots < 1 || rating === null) return undefined;
  let profile = get(idKey);
  if (!profile) {
    profile = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    // No persistence means no stable deduplication; don't share in that case.
    try {
      localStorage.setItem(idKey, profile);
    } catch {
      return undefined;
    }
  }
  return {
    v: ratingVersion,
    profile,
    shots: Math.max(1, Math.min(maxShotCount, Math.floor(shots / 5) * 5)),
    rating,
  };
}

let recentRead: { raw: string; own: string | null; at: number; rows: SeenRating[] } | undefined;

function cachedRead(raw: string, own: string | null, now: number): SeenRating[] | undefined {
  if (
    recentRead &&
    recentRead.raw === raw &&
    recentRead.own === own &&
    now >= recentRead.at &&
    now - recentRead.at < 1000
  )
    return recentRead.rows;
  return undefined;
}

export function storedPeerRatings(now: number): SeenRating[] {
  const raw = get(ratingCacheKey);
  if (!raw) return [];
  const own = get(idKey);
  const inMemory = cachedRead(raw, own, now);
  if (inMemory) return inMemory;
  const stored = parse(raw);
  if (!Array.isArray(stored)) return [];

  const items = new Map<string, SeenRating>();
  for (const row of stored.slice(0, maxProfiles)) {
    const value: unknown = row;
    if (!valid(value) || value.profile === own || !("seen" in value)) continue;
    if (boundedInteger(value.seen, now - sampleDays, now))
      items.set(value.profile, cleanSeenRating(value, value.seen));
  }
  const rows = [...items.values()];
  recentRead = { raw, own, at: now, rows };
  return rows;
}

function cleanSeenRating(value: RatingSample, seen: number): SeenRating {
  const { v, rating, shots, profile } = value;
  const details = "details" in value ? readRatingDetails(value.details) : undefined;
  return { v, rating, shots, profile, seen, ...(details && { details }) };
}

function isOlder(sample: SeenRating, last: SeenRating | undefined): boolean {
  return (
    !!last &&
    (last.shots > sample.shots || (last.shots === sample.shots && last.seen > sample.seen))
  );
}

function combinedSample(
  incoming: SeenRating,
  previous: SeenRating | undefined,
): SeenRating | undefined {
  if (!previous || previous.shots !== incoming.shots || previous.rating !== incoming.rating)
    return isOlder(incoming, previous) ? undefined : incoming;
  const details = incoming.details?.categories
    ? incoming.details
    : (previous.details ?? incoming.details);
  return { ...incoming, seen: Math.max(incoming.seen, previous.seen), ...(details && { details }) };
}

/** Keep a compact, stable sample and persist a full grid batch in one write. */
export function rememberPeerRatings(values: readonly SeenRating[], now = Date.now()): void {
  const prior = new Map(storedPeerRatings(now).map((row) => [row.profile, row]));
  const own = get(idKey);
  for (const sample of values) {
    if (!valid(sample) || sample.profile === own) continue;
    const incoming = cleanSeenRating(sample, sample.seen);
    const update = combinedSample(incoming, prior.get(sample.profile));
    if (update) prior.set(sample.profile, update);
  }
  const next = [...prior.values()].sort((a, b) => a.profile.localeCompare(b.profile));
  try {
    localStorage.setItem(ratingCacheKey, JSON.stringify(next.slice(0, maxProfiles)));
    if (typeof window !== "undefined") window.dispatchEvent(new Event(peerRatingsChanged));
  } catch {
    // A failed comparison write must not affect a match.
  }
}

export function rememberPeerRating(sample: RatingSample, now = Date.now()): void {
  rememberPeerRatings([{ ...sample, seen: now }], now);
}

export function peerComparison(rating: number | null, now = Date.now()) {
  const peers = storedPeerRatings(now).filter(({ shots }) => shots >= establishedShots);
  if (rating === null || peers.length < minimumSample)
    return { sampleSize: peers.length, percentile: null };
  let weight = 0;
  let below = 0;
  for (const peer of peers) {
    const w = confidence(peer.shots);
    weight += w;
    below += w * (peer.rating < rating ? 1 : peer.rating === rating ? 0.5 : 0);
  }
  return { sampleSize: peers.length, percentile: Math.round((100 * below) / weight) };
}

export interface PeerCategoryComparison {
  average: number | null;
  percentile: number | null;
  sampleSize: number;
}
type CategoryScores = Readonly<Record<string, { rating: number | null; shots: number }>>;

function comparisonFor(
  values: readonly number[],
  own: CategoryScores[string],
  peerMinimum: number,
  shotsMinimum: number,
): PeerCategoryComparison {
  const sampleSize = values.length;
  const ownRating = own.rating;
  const average =
    sampleSize < peerAverageMinimum
      ? null
      : Math.round(values.reduce((sum, value) => sum + value, 0) / sampleSize);
  const percentile =
    ownRating === null || own.shots < shotsMinimum || sampleSize < peerMinimum
      ? null
      : Math.round(
          (values.reduce(
            (sum, value) => sum + (value < ownRating ? 1 : value === ownRating ? 0.5 : 0),
            0,
          ) *
            100) /
            sampleSize,
        );
  return { average, percentile, sampleSize };
}

/** Peer comparisons are per-category samples, not pooled scores or a global leaderboard. */
export function peerCategoryComparisons(
  section: string,
  scores: CategoryScores,
  now = Date.now(),
): Record<string, PeerCategoryComparison> {
  return readPeerCategoryComparisons(now)(section, scores);
}

/** Reuse one peer snapshot across all categories shown together. */
export function readPeerCategoryComparisons(now = Date.now()) {
  const rows = storedPeerRatings(now);
  const established = rows
    .filter(({ shots }) => shots >= establishedShots)
    .map(({ rating }) => rating);
  const samples = new Map<string, number[]>();
  for (const row of rows) {
    for (const [key, rating] of row.details?.categories ?? []) {
      const values = samples.get(key) ?? [];
      values.push(rating);
      samples.set(key, values);
    }
  }
  return (section: string, scores: CategoryScores): Record<string, PeerCategoryComparison> => {
    if (section === "overall" && scores.Overall) {
      return {
        Overall: comparisonFor(established, scores.Overall, minimumSample, establishedShots),
      };
    }
    return Object.fromEntries(
      Object.entries(scores).map(([label, score]) => {
        const key = ratingCategoryKey(section, label);
        return [
          label,
          comparisonFor(
            key ? (samples.get(key) ?? []) : [],
            score,
            categoryPeerMinimum,
            categoryShotMinimum,
          ),
        ];
      }),
    );
  };
}
