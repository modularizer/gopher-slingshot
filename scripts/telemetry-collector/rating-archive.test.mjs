/** Optional telemetry peer records a bounded anonymous daily journal, without touching private reports. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openRatingArchive, readRatingArchive } from "./rating-archive.mjs";

test("rating archive survives restart, deduplicates, and rejects untrusted fields", () => {
  const temp = mkdtempSync(join(tmpdir(), "gopher-rating-"));
  const path = join(temp, "telemetry.sqlite");
  const source = "https://example.test/";
  const now = 2_000_000_000_000;
  const period = Math.floor(now / 300_000);
  const value = {
    period,
    rating: { v: 1, profile: "0".repeat(32), shots: 25, rating: 643, place: "not archived" },
  };
  try {
    assert.equal(readRatingArchive(path, source).profiles, 0);
    const store = openRatingArchive(path, source);
    try {
      assert.equal(store.record([value], now), 1);
      assert.equal(store.record([value], now), 0);
      assert.equal(store.record([{ ...value, period: period + 2 }], now), 0);
      assert.equal(store.record([{ ...value, rating: { ...value.rating, shots: 26 } }], now), 0);
      assert.equal(
        store.record([{ ...value, rating: { ...value.rating, shots: 30, rating: 646 } }], now),
        1,
      );
    } finally {
      store.close();
    }
    const details = {
      best: 900,
      meanMissMeters: 300,
      meanBearingErrorDeg: 8,
      meanRangeErrorMeters: 500,
    };
    const restarted = openRatingArchive(path, source);
    try {
      assert.equal(
        restarted.record(
          [
            {
              ...value,
              rating: { ...value.rating, shots: 30, rating: 646 },
              details: { ...details, privateNote: "do not archive" },
            },
          ],
          now,
        ),
        1,
      );
    } finally {
      restarted.close();
    }
    const saved = readRatingArchive(path, source);
    assert.equal(saved.profiles, 1);
    assert.equal(saved.snapshots, 1);
    assert.deepEqual(saved.latest[0], {
      profile: value.rating.profile,
      version: 1,
      at: period * 300_000,
      shots: 30,
      rating: 646,
      details,
    });
    assert.equal(readRatingArchive(path, "https://other.test/").profiles, 0);
  } finally {
    rmSync(temp, { force: true, recursive: true });
  }
});
