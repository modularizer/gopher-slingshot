/** Verification is separate from aggregation, and receipts commit to the exact score snapshot. */
import { expect, it } from "vitest";
import { certifiedLeaderboardWinner, signLeaderboardReceipt } from "./leaderboardFinality";
import { summarizeShard } from "./globalLeaderboard";

it("requires independent keys, not two copies of one receipt, and rejects changed boards", async () => {
  const config = {
    matchId: "test-round",
    playerCount: 2,
    shardSize: 2,
    maxScore: 100,
    bucketWidth: 5,
  };
  const settled = summarizeShard(
    config,
    0,
    [
      { seat: 0, score: 92 },
      { seat: 1, score: 81 },
    ],
    true,
  );
  const changed = summarizeShard(
    config,
    0,
    [
      { seat: 0, score: 50 },
      { seat: 1, score: 81 },
    ],
    true,
  );
  const algo = { name: "ECDSA", namedCurve: "P-256" };
  const a = await crypto.subtle.generateKey(algo, false, ["sign", "verify"]);
  const b = await crypto.subtle.generateKey(algo, false, ["sign", "verify"]);
  const manifestDigest = "1".repeat(64);
  const policy = {
    manifestDigest,
    quorum: 2,
    auditors: new Map([
      ["a", a.publicKey],
      ["b", b.publicKey],
    ]),
  };
  const receipt = {
    auditor: "a",
    signature: await signLeaderboardReceipt(manifestDigest, settled, a.privateKey),
  };
  const receipts = [
    receipt,
    {
      auditor: "b",
      signature: await signLeaderboardReceipt(manifestDigest, settled, b.privateKey),
    },
  ];
  expect(
    await certifiedLeaderboardWinner(config, settled, policy, [receipt, receipt]),
  ).toBeUndefined();
  expect(await certifiedLeaderboardWinner(config, changed, policy, receipts)).toBeUndefined();
  expect(
    await certifiedLeaderboardWinner(
      config,
      settled,
      { ...policy, manifestDigest: "2".repeat(64) },
      receipts,
    ),
  ).toBeUndefined();
  expect(await certifiedLeaderboardWinner(config, settled, policy, receipts)).toEqual({
    seat: 0,
    score: 92,
  });
});
