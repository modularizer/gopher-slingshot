/** Coarse per-profile scoring diagnostics, never the details of an individual shot. */
import { decodeCategories, type SharedCategory } from "./ratingCategories";
import type { playerProgress } from "./summarize";

export interface RatingDetails {
  best: number;
  meanMissMeters: number | null;
  meanBearingErrorDeg: number | null;
  meanRangeErrorMeters: number | null;
  categories?: readonly SharedCategory[];
}

/** Only rounded all-time aggregates may leave the browser. */
export function summarizeRatingDetails(
  all: ReturnType<typeof playerProgress>["all"],
): RatingDetails {
  const rounded = (value: number | null, step: number) =>
    value === null ? null : Math.round(value / step) * step;
  return {
    best: Math.round(all.bestQuality ?? 0),
    meanMissMeters: rounded(all.averageMissMeters, 100),
    meanBearingErrorDeg: rounded(all.averageAngleDeg, 1),
    meanRangeErrorMeters: rounded(all.averageRangeErrorMeters, 100),
  };
}

function measurement(value: unknown, upper: number): value is number | null {
  return (
    value === null ||
    (typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= upper)
  );
}

/** Reject extra fields instead of inadvertently forwarding them. */
export function readRatingDetails(value: unknown): RatingDetails | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const {
    best,
    meanMissMeters,
    meanBearingErrorDeg,
    meanRangeErrorMeters,
    categories: rawCategories,
  } = Object.fromEntries<unknown>(Object.entries(value));
  if (typeof best !== "number" || !measurement(best, 1000)) return undefined;
  if (
    !measurement(meanMissMeters, 21_000_000) ||
    !measurement(meanBearingErrorDeg, 180) ||
    !measurement(meanRangeErrorMeters, 1e9)
  )
    return undefined;
  const categories = decodeCategories(rawCategories);
  return {
    best,
    meanMissMeters,
    meanBearingErrorDeg,
    meanRangeErrorMeters,
    ...(categories && { categories }),
  };
}
