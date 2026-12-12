/** Optional independent auditor receipts. No trusted keys are accepted from the scoreboard wire. */
import {
  leaderboardWinner,
  type LeaderboardConfig,
  type LeaderboardEntry,
  type LeaderboardSummary,
} from "./globalLeaderboard";
import { packed, sign, verify, hex } from "./identity";

export interface LeaderboardReceipt {
  auditor: string;
  signature: string;
}
export interface LeaderboardFinalityPolicy {
  /** A digest of the pre-agreed roster and cutoff/forfeit policy. */
  manifestDigest: string;
  /** Pre-pinned verification keys from the manifest; never chosen by the root relay. */
  auditors: ReadonlyMap<string, CryptoKey>;
  quorum: number;
}

function input(manifestDigest: string, summary: LeaderboardSummary): Uint8Array<ArrayBuffer> {
  return packed(
    "gopher-leaderboard-final-v1",
    manifestDigest,
    summary.key,
    summary.firstShard,
    summary.span,
    summary.resolved,
    summary.scored,
    summary.final,
    summary.histogram,
    summary.podium.map(({ seat, score }) => [seat, score]),
  );
}

/** Call only after checking shard closures against admitted, verified scores and explicit forfeits. */
export function signLeaderboardReceipt(
  manifestDigest: string,
  summary: LeaderboardSummary,
  privateKey: CryptoKey,
): Promise<string> {
  if (!summary.final) throw new Error("Cannot attest an incomplete leaderboard");
  return sign(privateKey, input(manifestDigest, summary));
}

function validPolicy(policy: LeaderboardFinalityPolicy): boolean {
  return (
    /^[a-f0-9]{64}$/u.test(policy.manifestDigest) &&
    Number.isSafeInteger(policy.quorum) &&
    policy.quorum >= 2 &&
    policy.quorum <= policy.auditors.size &&
    policy.auditors.size <= 32
  );
}

/**
 * A quorum authenticates the exact closed board under the manifest's auditor trust model.
 * This is not trustless proof that auditors checked all source records or resisted collusion.
 */
export async function certifiedLeaderboardWinner(
  config: LeaderboardConfig,
  summary: LeaderboardSummary,
  policy: LeaderboardFinalityPolicy,
  receipts: readonly LeaderboardReceipt[],
): Promise<LeaderboardEntry | undefined> {
  const winner = leaderboardWinner(config, summary, true);
  if (!winner || !validPolicy(policy) || receipts.length > 64) return;
  return (await matchesQuorum(summary, policy, receipts)) ? winner : undefined;
}

async function matchesQuorum(
  summary: LeaderboardSummary,
  policy: LeaderboardFinalityPolicy,
  receipts: readonly LeaderboardReceipt[],
): Promise<boolean> {
  const message = input(policy.manifestDigest, summary);
  const verified = new Set<string>();
  for (const receipt of receipts) {
    const key = policy.auditors.get(receipt.auditor);
    if (!key || !/^[\w-]{86}$/u.test(receipt.signature)) continue;
    const fingerprint = await crypto.subtle
      .exportKey("spki", key)
      .then(hex)
      .catch(() => undefined);
    if (!fingerprint || verified.has(fingerprint)) continue;
    if (await verify(key, receipt.signature, message).catch(() => false)) verified.add(fingerprint);
    if (verified.size === policy.quorum) return true;
  }
  return false;
}
