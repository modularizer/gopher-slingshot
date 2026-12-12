/** Validate sparse roles and exact no-loss path lengths without allocating a room-sized graph. */
import { describe, expect, it } from "vitest";
import { fourWayNeighbors, intactFourWayRoute } from "./index";

describe("structured four-way room", () => {
  it.each([1, 2, 7, 101, 1000, 10_000, 1_000_000])(
    "has reciprocal roles and at most eight links at %i seats",
    (n) => {
      for (let i = 0; i < Math.min(n, 103); i++) {
        const seat = Math.floor((i * n) / Math.min(n, 103));
        const graph = fourWayNeighbors(n, seat);
        expect(graph.connections.length).toBeLessThanOrEqual(8);
        expect(graph.connections).not.toContain(seat);
        expect(graph.upstream.length).toBeLessThanOrEqual(4);
        expect(graph.downstream.length).toBeLessThanOrEqual(4);
        for (const down of graph.downstream)
          expect(fourWayNeighbors(n, down).upstream).toContain(seat);
        for (const up of graph.upstream) expect(fourWayNeighbors(n, up).downstream).toContain(seat);
      }
    },
  );

  it.each([
    [100, 4],
    [1000, 5],
    [10_000, 7],
    [1_000_000, 10],
  ])("finds an intact route at %i seats within %i jumps", (n, max) => {
    for (let j = 0; j < 137; j++) {
      const from = (j * 8317) % n;
      const goal = (j * 9517 + 17) % n;
      const route = intactFourWayRoute(n, from, goal);
      let last = from;
      for (const hop of route) {
        expect(fourWayNeighbors(n, last).downstream).toContain(hop);
        last = hop;
      }
      expect(last).toBe(goal);
      expect(route.length).toBeLessThanOrEqual(max);
    }
  });

  it("rejects out-of-roster positions and handles a single-member room", () => {
    expect(fourWayNeighbors(1, 0).connections).toEqual([]);
    expect(intactFourWayRoute(1, 0, 0)).toEqual([]);
    expect(() => fourWayNeighbors(100, 100)).toThrow(RangeError);
  });
});
