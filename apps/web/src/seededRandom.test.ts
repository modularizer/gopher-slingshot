/** Seeded randomness is the same for everyone and different for different seeds. */
import { describe, expect, it } from "vitest";
import { hashSeed, seededRandom, seededShuffle } from "./seededRandom";

describe("seeded randomness", () => {
  it("repeats the same numbers for the same seed", () => {
    const a = seededRandom(1234);
    const b = seededRandom(1234);
    const first = Array.from({ length: 5 }, () => a());
    expect(Array.from({ length: 5 }, () => b())).toEqual(first);
    for (const value of first) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    // Pinned: course links and daily challenges depend on these exact values never changing.
    expect(first).toEqual([
      0.07329497812315822, 0.7034119898453355, 0.9028560190927237, 0.9705493662040681,
      0.04096397617831826,
    ]);
  });

  it("shuffles into the same order for the same seed, keeping every item once", () => {
    const items = Array.from({ length: 40 }, (_, index) => index);
    const order = seededShuffle(items, 99);
    expect(seededShuffle(items, 99)).toEqual(order);
    expect([...order].sort((a, b) => a - b)).toEqual(items);
    expect(seededShuffle(items, 100)).not.toEqual(order);
    expect(items[0]).toBe(0);
  });

  it("is close to uniform: each item leads about equally often", () => {
    const lead = new Array<number>(5).fill(0);
    for (let seed = 0; seed < 5000; seed += 1) {
      const first = seededShuffle([0, 1, 2, 3, 4], seed)[0] ?? 0;
      lead[first] = (lead[first] ?? 0) + 1;
    }
    for (const count of lead) expect(Math.abs(count - 1000)).toBeLessThan(150);
  });

  it("hashes text to a stable 32-bit seed", () => {
    expect(hashSeed("gopher-daily:2026-12-05:1")).toBe(hashSeed("gopher-daily:2026-12-05:1"));
    expect(hashSeed("a")).not.toBe(hashSeed("b"));
    expect(hashSeed("")).toBeGreaterThanOrEqual(0);
    expect(hashSeed("x")).toBeLessThanOrEqual(0xffffffff);
  });
});
