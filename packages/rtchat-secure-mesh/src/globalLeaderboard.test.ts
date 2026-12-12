/** Check exact top-three, histogram bounds and explicit coverage without assuming transport. */
import { describe, expect, it } from "vitest";
import {
  emptyLeaderboardSummary,
  leaderboardRank,
  leaderboardRootSpan,
  leaderboardWinner,
  mergeLeaderboardSummaries,
  summarizeShard,
  validLeaderboardSummary,
  type LeaderboardConfig,
  type LeaderboardResult,
  type LeaderboardSummary,
} from "./globalLeaderboard";

const config = {
  matchId: "room:1700000000000:final",
  playerCount: 11,
  shardSize: 4,
  maxScore: 999,
  bucketWidth: 100,
} satisfies LeaderboardConfig;

const rows = (offset: number, scores: (number | null)[]): LeaderboardResult[] =>
  scores.map((score, index) => ({ seat: offset + index, score }));

function union(config: LeaderboardConfig, left: LeaderboardSummary, right: LeaderboardSummary) {
  return mergeLeaderboardSummaries(config, left, right);
}

function finalists() {
  const left = summarizeShard(config, 0, rows(0, [910, 850, 890, 900]), true);
  const mid = summarizeShard(config, 1, rows(4, [800, 900, null, 0]), true);
  const right = summarizeShard(config, 2, rows(8, [990, 910, 110]), true);
  return { left, mid, right };
}

describe("global leaderboard aggregation", () => {
  it("merges reverse-order siblings identically and keeps score ties deterministic", () => {
    const { left, mid, right } = finalists();
    const empty = emptyLeaderboardSummary(config, 3);
    const l = union(config, mid, left);
    const r = union(config, empty, right);
    const result = union(config, r, l);
    expect(result).toEqual(union(config, l, r));
    expect(result.resolved).toBe(11);
    expect(result.scored).toBe(10);
    expect(result.final).toBe(true);
    expect(result.histogram).toEqual([1, 1, 0, 0, 0, 0, 0, 0, 3, 5]);
    expect(result.podium).toEqual([
      { seat: 8, score: 990 },
      { seat: 0, score: 910 },
      { seat: 9, score: 910 },
    ]);
    expect(leaderboardWinner(config, result, false)).toBeUndefined();
    expect(leaderboardWinner(config, result, true)).toEqual(result.podium[0]);
    expect(leaderboardRank(config, result, 910, 0)).toEqual({ best: 2, estimate: 2, worst: 2 });
  });

  it("distinguishes missing results from no-shows and widens rank bounds until the root settles", () => {
    const { left, mid } = finalists();
    const unseen = emptyLeaderboardSummary(config, 2, 2);
    const partial = union(config, union(config, left, mid), unseen);
    expect(leaderboardWinner(config, partial, true)).toBeUndefined();
    expect(leaderboardRank(config, partial, 890)).toEqual({ best: 4, estimate: 7, worst: 10 });
    expect(leaderboardRank(config, partial, 910, 0)).toEqual({ best: 1, estimate: 2, worst: 4 });
    expect(() => summarizeShard(config, 2, rows(8, [190]), true)).toThrow(/every seat/);
  });

  it("deduplicates score copies, rejects contradictions and prevents overlapping merges", () => {
    const { left, mid, right } = finalists();
    expect(summarizeShard(config, 0, rows(0, [100]).concat(rows(0, [100]))).scored).toBe(1);
    expect(() => summarizeShard(config, 0, rows(0, [100]).concat(rows(0, [null])))).toThrow(
      /Conflicting/,
    );
    expect(() => summarizeShard(config, 0, rows(5, [100]))).toThrow(/Invalid/);
    expect(() => union(config, left, left)).toThrow(/siblings/);
    expect(() => union(config, mid, right)).toThrow(/siblings/);
    expect(() => union(config, union(config, left, mid), left)).toThrow(/siblings/);
  });

  it("rejects insufficient coverage, bogus histogram data, malformed top entries and wrong games", () => {
    const { left } = finalists();
    for (const bad of [
      null,
      { ...left, resolved: 3 },
      { ...left, histogram: left.histogram.map(() => NaN) },
      { ...left, podium: [false, ...left.podium.slice(1)] },
      { ...left, podium: [{ seat: 10, score: 910 }, ...left.podium.slice(1)] },
      { ...left, podium: [left.podium[1], left.podium[0], left.podium[2]] },
      { ...left, podium: [left.podium[0], left.podium[0], left.podium[2]] },
    ])
      expect(validLeaderboardSummary(config, bad)).toBe(false);
    expect(validLeaderboardSummary({ ...config, matchId: "another round" }, left)).toBe(false);
    expect(validLeaderboardSummary({ ...config, maxScore: 998 }, left)).toBe(false);
  });

  it("matches a flat exact scoreboard and contains every checked rank for thousands of actual entries", () => {
    const large = { ...config, playerCount: 5_127, shardSize: 64, bucketWidth: 10 };
    const scores = Array.from({ length: large.playerCount }, (_, seat) => ({
      seat,
      score: (seat * 313 + 7) % 997,
    }));
    let active = Array.from({ length: leaderboardRootSpan(large) }, (_, shard) =>
      summarizeShard(
        large,
        shard,
        scores.slice(shard * large.shardSize, (shard + 1) * large.shardSize),
        true,
      ),
    );
    while (active.length > 1)
      active = active.flatMap((node, i) => {
        const sibling = active[i + 1];
        return i % 2 === 0 && sibling ? [union(large, node, sibling)] : [];
      });
    const root = active[0];
    if (!root) throw new Error("Missing test root");
    const sorted = [...scores].sort((a, b) => b.score - a.score || a.seat - b.seat);
    expect(root.resolved).toBe(scores.length);
    expect(root.podium).toEqual(sorted.slice(0, 3));
    expect(root.histogram.reduce((a, b) => a + b, 0)).toBe(scores.length);
    sorted.forEach(({ score, seat }, index) => {
      const rank = leaderboardRank(large, root, score, seat);
      if (index + 1 < rank.best || index + 1 > rank.worst)
        throw new Error("Rank fell outside interval");
    });
  });

  it.each([1_000_000, 100_000_000])(
    "represents %i modeled seats with bounded summaries",
    (playerCount) => {
      const large = { ...config, playerCount, shardSize: 64 };
      const span = leaderboardRootSpan(large) / 2;
      const split = span * large.shardSize;
      const uniformSubtree = (firstShard: number, start: number, count: number) => {
        const summary = emptyLeaderboardSummary(large, firstShard, span);
        summary.final = true;
        summary.resolved = count;
        summary.scored = count;
        summary.histogram[0] = count;
        summary.podium = [start, start + 1, start + 2].map((seat) => ({ seat, score: 3 }));
        return summary;
      };
      const root = union(
        large,
        uniformSubtree(0, 0, split),
        uniformSubtree(span, split, playerCount - split),
      );
      expect(root.resolved).toBe(playerCount);
      expect(root.histogram[0]).toBe(playerCount);
      expect(leaderboardWinner(large, root, true)?.seat).toBe(0);
      expect(JSON.stringify(root).length).toBeLessThan(360);
    },
  );
});
