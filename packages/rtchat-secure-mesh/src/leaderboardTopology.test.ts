/** Role lookup uses only local arithmetic, even for a hundred million admitted seats. */
import { expect, it } from "vitest";
import { leaderboardRelayRole, leaderboardViewerRole } from "./leaderboardTopology";

it("addresses the last real shard at 100M without allocating the roster or virtual tree", () => {
  const config = {
    matchId: "big",
    playerCount: 100_000_000,
    shardSize: 100,
    maxScore: 1000,
    bucketWidth: 10,
  };
  let address: number | undefined = 1;
  let last: ReturnType<typeof leaderboardRelayRole>;
  let edges = 0;
  while (address !== undefined) {
    last = leaderboardRelayRole(config, address);
    address = last?.right ?? last?.left;
    if (address !== undefined) edges++;
  }
  expect(edges).toBe(20);
  expect(last).toMatchObject({ firstShard: 999_999, span: 1 });
});
it("gives each viewer at most one parent and two children", () => {
  expect(leaderboardViewerRole(0, 100)).toEqual({ left: 1, right: 2 });
  expect(leaderboardViewerRole(1, 100)).toEqual({ parent: 0, left: 3, right: 4 });
  expect(leaderboardViewerRole(99, 100)).toEqual({ parent: 49 });
  expect(leaderboardViewerRole(100, 100)).toBeUndefined();
});
