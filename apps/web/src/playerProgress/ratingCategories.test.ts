/** ratingCategories game code and checks. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { decodeCategories } from "./ratingCategories";
import {
  peerCategoryComparisons,
  rememberPeerRating,
  rememberPeerRatings,
  storedPeerRatings,
} from "./peerRatings";
import type { RatingDetails } from "./ratingDetails";
import { decodeGridRatings, ratingPage, ratingPeriod } from "./ratingGridState";

const moment = 1_800_000_000_000;
const details = {
  best: 900,
  meanMissMeters: 300,
  meanBearingErrorDeg: 10,
  meanRangeErrorMeters: 700,
} satisfies RatingDetails;
const profileId = (n: number): string => n.toString(16).padStart(32, "0");

afterEach(() => vi.unstubAllGlobals());

describe("privacy-bounded per-category ratings", () => {
  it("rejects arbitrary keys and unestablished counts, and deduplicates categories", () => {
    expect(
      decodeCategories([
        ["continent:Asia", 640, 25],
        ["continent:Asia", 999, 25],
        ["game:My private place", 200, 15],
        ["distance:Long", 500, 7],
        ["distance:Medium", 500, 11],
        ["type:Launch", 1100, 50],
        ["hemisphere:Western", 400, 15],
      ]),
    ).toEqual([
      ["continent:Asia", 640, 25],
      ["hemisphere:Western", 400, 15],
    ]);
  });
  it("rates each category against only the peers with sufficient shots in that category", () => {
    const state = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => state.get(key) ?? null,
      setItem: (key: string, value: string) => {
        state.set(key, value);
      },
    });
    const rows = Array.from({ length: 8 }, (_, i) => ({
      v: 1 as const,
      profile: profileId(i + 1),
      shots: 25,
      rating: 950,
      seen: moment,
      details: { ...details, categories: [["continent:Asia", 200 + i * 100, 15]] as const },
    }));
    rememberPeerRatings(rows, moment);
    // A late direct room summary of the same version must not erase the richer grid sample.
    const first = rows[0];
    if (first)
      rememberPeerRating(
        { v: first.v, profile: first.profile, rating: first.rating, shots: first.shots },
        moment + 100,
      );
    expect(storedPeerRatings(moment + 100)[0]?.details?.categories).toHaveLength(1);
    expect(
      peerCategoryComparisons(
        "continent",
        {
          Asia: { rating: 550, shots: 25 },
          Africa: { rating: 550, shots: 25 },
        },
        moment + 100,
      ),
    ).toEqual({
      Asia: { average: 550, percentile: 50, sampleSize: 8 },
      Africa: { average: null, percentile: null, sampleSize: 0 },
    });
    expect(
      peerCategoryComparisons("continent", { Asia: { rating: 550, shots: 5 } }, moment + 100).Asia
        ?.percentile,
    ).toBeNull();
  });
  it("fits a bounded wire page and decodes the category samples unchanged", () => {
    const rows = Array.from({ length: 24 }, (_, i) => ({
      period: ratingPeriod(moment),
      rating: { v: 1 as const, profile: profileId(i + 1), shots: 25, rating: 750 },
      details: {
        ...details,
        categories: [
          ["continent:Asia", 680, 15],
          ["game:Trivia", 720, 10],
        ] as const,
      },
    }));
    const page = ratingPage(rows, 800);
    expect(page.count).toBeGreaterThan(0);
    expect(page.count).toBeLessThan(24);
    expect(new TextEncoder().encode(page.message).length).toBeLessThanOrEqual(800);
    expect(decodeGridRatings(page.message, moment)).toEqual(rows.slice(0, page.count));
  });
});
