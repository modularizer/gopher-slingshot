/** Share one exact aggregate per journal revision, never a separate full scan for each peer. */
import { canRunSupplemental, onSupplementalBudget, supplementalIdle } from "../supplementalBudget";
import { historyGeneration, localShotKeyPrefix } from "./historyDb";
import type { RewardId } from "./rewards";
import type { RatingDetails } from "./ratingDetails";

interface RatingSummary {
  rating: number | null;
  shots: number;
  details: RatingDetails;
  achievements: readonly RewardId[];
}
let latest: { generation: number; read: Promise<RatingSummary | null> } | undefined;
const rowsPerIdle = 24;

function measure(supplemental = true): Promise<RatingSummary | null> {
  const allowed = supplemental ? canRunSupplemental : () => true;
  if (!allowed() || typeof Worker !== "function") return Promise.resolve(null);
  return new Promise((resolve) => {
    let worker: Worker | undefined;
    let cancelIdle: (() => void) | undefined;
    const cleanup: { unsubscribe?: () => void } = {};
    let finished = false;
    const rows = new Map<string, string>();
    let index = 0;
    const finish = (value: RatingSummary | null) => {
      if (finished) return;
      finished = true;
      cancelIdle?.();
      cleanup.unsubscribe?.();
      worker?.terminate();
      resolve(value);
    };
    function dispatch(): void {
      try {
        worker = new Worker(new URL("./ratingSummary.worker.ts", import.meta.url), {
          type: "module",
        });
        worker.onmessage = (event: MessageEvent<RatingSummary | null>) => {
          finish(event.data);
        };
        worker.onerror = () => {
          finish(null);
        };
        worker.postMessage(rows);
      } catch {
        finish(null);
      }
    }
    function copy(): void {
      try {
        const stop = Math.min(localStorage.length, index + rowsPerIdle);
        for (; index < stop; index++) {
          const key = localStorage.key(index);
          if (!key?.startsWith(localShotKeyPrefix)) continue;
          const row = localStorage.getItem(key);
          if (row) rows.set(key, row);
        }
        if (index < localStorage.length) {
          cancelIdle = supplementalIdle(copy, allowed);
          return;
        }
      } catch {
        // IndexedDB remains available on browsers with localStorage disabled.
      }
      dispatch();
    }
    if (supplemental)
      cleanup.unsubscribe = onSupplementalBudget((ready) => {
        if (!ready) finish(null);
      });
    if (allowed()) cancelIdle = supplementalIdle(copy, allowed);
    else finish(null);
  });
}

export function readRatingSummary(): Promise<RatingSummary | null> {
  if (!canRunSupplemental()) return Promise.resolve(null);
  const generation = historyGeneration();
  if (latest?.generation === generation) return latest.read;
  const read = measure();
  latest = { generation, read };
  void read.then((value) => {
    if (!value && latest?.read === read) latest = undefined;
  });
  return read;
}

export type PlayerRating = { rating: number; shots: number };
let ownLatest: { generation: number; read: Promise<PlayerRating | null> } | undefined;

/** The visible rating is local UI, not a background network feature. */
export function readOwnRating(): Promise<PlayerRating | null> {
  const generation = historyGeneration();
  if (ownLatest?.generation === generation) return ownLatest.read;
  const read = measure(false).then(async (summary) => {
    if (summary)
      return summary.rating === null ? null : { rating: summary.rating, shots: summary.shots };
    const { loadProgress } = await import("./progressSource");
    const progress = await loadProgress();
    return progress.rating === null ? null : { rating: progress.rating, shots: progress.all.shots };
  });
  ownLatest = { generation, read };
  void read.catch(() => {
    if (ownLatest?.read === read) ownLatest = undefined;
  });
  return read;
}
