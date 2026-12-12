/** Grid payloads are bounded, deduplicated, and stable under out-of-order delivery. */
import { describe, expect, it } from "vitest";
import {
  decodeGridRatings,
  encodeGridRatings,
  RatingGridState,
  ratingPeriod,
  type RatingPublication,
} from "./ratingGridState";
import { meshNeighbors } from "../scoreMeshTopology";

const now = 2_000_000_000_000;
const period = ratingPeriod(now);
const sample = (i: number): RatingPublication => ({
  period,
  rating: { v: 1, rating: i % 1000, shots: 25, profile: i.toString(16).padStart(32, "0") },
});

describe("cross-room grid", () => {
  it("relays every new update, bounded to 256 samples on repair with deterministic merge order", () => {
    const a = new RatingGridState();
    const b = new RatingGridState();
    const input = Array.from({ length: 500 }, (_, i) => sample(i));
    expect(a.merge(input)).toHaveLength(500);
    expect(a.merge(input)).toHaveLength(0);
    b.merge([...input].reverse());
    expect(a.snapshot(now)).toEqual(b.snapshot(now));
    expect(a.snapshot(now).length).toBeLessThanOrEqual(256);
  });
  it("always includes the local publication and refuses to replace it with a relay's copy", () => {
    const grid = new RatingGridState();
    const own = sample(950);
    grid.publish(own);
    grid.merge(Array.from({ length: 500 }, (_, i) => sample(i)));
    expect(grid.merge([{ ...own, period: own.period + 1 }])).toEqual([]);
    expect(grid.snapshot(now)).toContain(own);
  });
  it("carries coarse score details and strips unrecognized data", () => {
    const details = {
      best: 900,
      meanMissMeters: 200,
      meanBearingErrorDeg: 4,
      meanRangeErrorMeters: 500,
    };
    const row = { ...sample(2), details };
    const raw = encodeGridRatings([row]).replace(
      '"best":900',
      '"privatePlace":"not forwarded","best":900',
    );
    expect(decodeGridRatings(raw, now)).toEqual([row]);
  });
  it("rejects oversize and expired messages, and never accepts a game record", () => {
    const good = sample(2);
    expect(decodeGridRatings(encodeGridRatings([good]), now)).toEqual([good]);
    expect(decodeGridRatings(encodeGridRatings([{ ...good, period: period - 9000 }]), now)).toEqual(
      [],
    );
    expect(decodeGridRatings("gopher-rating-grid-v1:" + "x".repeat(96_000), now)).toEqual([]);
    expect(decodeGridRatings('{"kind":"events","room":"test"}', now)).toEqual([]);
  });
  it("uses the existing symmetric rings with at most four links per tier", () => {
    const ids = Array.from({ length: 100 }, (_, i) => i.toString(16).padStart(12, "0"));
    for (const id of ids) {
      const peers = meshNeighbors(id, ids, 2);
      expect(peers.size).toBeLessThanOrEqual(4);
      for (const peer of peers) expect(meshNeighbors(peer, ids, 2).has(id)).toBe(true);
    }
  });
});
