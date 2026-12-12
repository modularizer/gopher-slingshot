/** Constant-state address calculations for a sharded bracket. Resolve only your adjacent roles. */
import { leaderboardRootSpan, type LeaderboardConfig } from "./globalLeaderboard";

export interface LeaderboardRelayRole {
  firstShard: number;
  span: number;
  parent?: number;
  left?: number;
  right?: number;
}

/**
 * Virtual role 1 is the root; children are 2r and 2r+1. Empty padding owns no role.
 * A match's discovery layer resolves these *virtual roles* to authenticated live peers.
 */
export function leaderboardRelayRole(
  config: LeaderboardConfig,
  role: number,
): LeaderboardRelayRole | undefined {
  const rootSpan = leaderboardRootSpan(config);
  if (!Number.isSafeInteger(role) || role < 1 || role >= 2 * rootSpan) return;
  const width = 2 ** Math.floor(Math.log2(role));
  const span = rootSpan / width;
  const firstShard = (role - width) * span;
  const shards = Math.ceil(config.playerCount / config.shardSize);
  if (firstShard >= shards) return;
  return {
    firstShard,
    span,
    ...(role > 1 && { parent: Math.floor(role / 2) }),
    ...(span > 1 && { left: 2 * role }),
    ...(span > 1 && firstShard + span / 2 < shards && { right: 2 * role + 1 }),
  };
}

/**
 * The shard's snapshot is multicast along bounded local branches, not a direct link from
 * the relay to each player. Viewer ordinal 0 is the shard relay; viewer n has at most 3
 * adjacent roles. Callers may reuse these links for local traffic.
 */
export function leaderboardViewerRole(
  ordinal: number,
  viewers: number,
): Pick<LeaderboardRelayRole, "parent" | "left" | "right"> | undefined {
  if (!Number.isSafeInteger(viewers) || !Number.isSafeInteger(ordinal)) return;
  if (viewers < 1 || ordinal < 0 || ordinal >= viewers) return;
  const left = 2 * ordinal + 1;
  return {
    ...(ordinal > 0 && { parent: Math.floor((ordinal - 1) / 2) }),
    ...(left < viewers && { left }),
    ...(left + 1 < viewers && { right: left + 1 }),
  };
}
