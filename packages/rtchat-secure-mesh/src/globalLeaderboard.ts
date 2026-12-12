/** Mergeable leaderboard summaries over a pre-agreed roster of unique ordinal seats. */
export interface LeaderboardConfig {
  /** Identifies the game and scoring period (match total or one specific round). */
  matchId: string;
  playerCount: number;
  shardSize: number;
  maxScore: number;
  bucketWidth: number;
}

export interface LeaderboardEntry {
  /** Ordinal assigned by the roster, not chosen by the shooter. Breaks score ties. */
  seat: number;
  score: number;
}

export interface LeaderboardResult {
  seat: number;
  /** Resolved non-score (forfeit, no shot, etc.), distinct from a zero-point shot. */
  score: number | null;
}

export interface LeaderboardSummary {
  key: string;
  firstShard: number;
  span: number;
  resolved: number;
  scored: number;
  final: boolean;
  histogram: number[];
  podium: LeaderboardEntry[];
}

export interface LeaderboardRank {
  best: number;
  estimate: number;
  worst: number;
}

const maxPlayers = 100_000_000;
const maxBuckets = 512;
const whole = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;

function validRoster(config: LeaderboardConfig): boolean {
  const { matchId, playerCount, shardSize } = config;
  return (
    Boolean(matchId) &&
    matchId.length <= 256 &&
    whole(playerCount) &&
    playerCount >= 1 &&
    playerCount <= maxPlayers &&
    whole(shardSize) &&
    shardSize >= 1 &&
    shardSize <= maxPlayers
  );
}

function dimensions(config: LeaderboardConfig) {
  const { matchId, playerCount, shardSize, maxScore, bucketWidth } = config;
  if (!validRoster(config) || !whole(maxScore) || !whole(bucketWidth) || bucketWidth < 1)
    throw new Error("Invalid leaderboard config");
  const bins = Math.floor(maxScore / bucketWidth) + 1;
  if (bins > maxBuckets) throw new Error("Leaderboard histogram exceeds the bucket bound");
  const shards = Math.ceil(playerCount / shardSize);
  return {
    bins,
    rootSpan: 2 ** Math.ceil(Math.log2(shards)),
    key: JSON.stringify([1, matchId, playerCount, shardSize, maxScore, bucketWidth]),
  };
}

export function leaderboardRootSpan(config: LeaderboardConfig): number {
  return dimensions(config).rootSpan;
}

function inRange(firstShard: number, span: number, rootSpan: number): boolean {
  return (
    whole(firstShard) &&
    whole(span) &&
    span >= 1 &&
    Number.isInteger(Math.log2(span)) &&
    firstShard % span === 0 &&
    firstShard + span <= rootSpan
  );
}

function seats(config: LeaderboardConfig, firstShard: number, span: number) {
  const seat = (shard: number) => Math.min(config.playerCount, shard * config.shardSize);
  return { start: seat(firstShard), end: seat(firstShard + span) };
}

function validScore(config: LeaderboardConfig, score: number): boolean {
  return whole(score) && score <= config.maxScore;
}

const compareEntries = (a: LeaderboardEntry, b: LeaderboardEntry): number =>
  b.score - a.score || a.seat - b.seat;

/** Padded spans without players can be finalized without network input. */
export function emptyLeaderboardSummary(
  config: LeaderboardConfig,
  firstShard: number,
  span = 1,
): LeaderboardSummary {
  const { bins, rootSpan, key } = dimensions(config);
  if (!inRange(firstShard, span, rootSpan)) throw new Error("Invalid leaderboard span");
  const { start, end } = seats(config, firstShard, span);
  return {
    key,
    firstShard,
    span,
    resolved: 0,
    scored: 0,
    final: start === end,
    histogram: Array<number>(bins).fill(0),
    podium: [],
  };
}

/** Score only authenticated roster results; retransmits dedup by seat. */
export function summarizeShard(
  config: LeaderboardConfig,
  shard: number,
  results: Iterable<LeaderboardResult>,
  finalize = false,
): LeaderboardSummary {
  const summary = emptyLeaderboardSummary(config, shard);
  const { start, end } = seats(config, shard, 1);
  const seen = new Map<number, number | null>();
  for (const result of results) {
    if (!recordSeat(config, seen, result, start, end) || result.score === null) continue;
    recordScore(config, summary, { seat: result.seat, score: result.score });
  }
  summary.resolved = seen.size;
  if (finalize && summary.resolved !== end - start)
    throw new Error("Cannot finalize until every seat is resolved");
  summary.final ||= finalize;
  return summary;
}

function recordSeat(
  config: LeaderboardConfig,
  seen: Map<number, number | null>,
  { seat, score }: LeaderboardResult,
  start: number,
  end: number,
): boolean {
  if (!whole(seat) || seat < start || seat >= end || (score !== null && !validScore(config, score)))
    throw new Error("Invalid leaderboard result");
  if (seen.has(seat)) {
    if (seen.get(seat) !== score) throw new Error("Conflicting leaderboard results");
    return false;
  }
  seen.set(seat, score);
  return true;
}

function recordScore(
  config: LeaderboardConfig,
  summary: LeaderboardSummary,
  entry: LeaderboardEntry,
): void {
  const bin = Math.floor(entry.score / config.bucketWidth);
  summary.histogram[bin] = (summary.histogram[bin] ?? 0) + 1;
  summary.scored += 1;
  const last = summary.podium[2];
  if (last && compareEntries(entry, last) >= 0) return;
  summary.podium.push(entry);
  summary.podium.sort(compareEntries);
  if (summary.podium.length > 3) summary.podium.pop();
}

/** Structural checks only. Valid structure is not proof of an honest score or summary. */
export function validLeaderboardSummary(
  config: LeaderboardConfig,
  value: unknown,
): value is LeaderboardSummary {
  if (typeof value !== "object" || value === null) return false;
  const { bins, rootSpan, key } = dimensions(config);
  const summary = value as LeaderboardSummary;
  return (
    summary.key === key &&
    inRange(summary.firstShard, summary.span, rootSpan) &&
    validCoverage(config, summary) &&
    validHistogram(summary, bins) &&
    Array.isArray(summary.podium) &&
    summary.podium.length === Math.min(3, summary.scored) &&
    validPodium(config, summary)
  );
}

function validCoverage(config: LeaderboardConfig, summary: LeaderboardSummary): boolean {
  const { resolved, scored, final } = summary;
  const { start, end } = seats(config, summary.firstShard, summary.span);
  return (
    whole(resolved) &&
    whole(scored) &&
    scored <= resolved &&
    resolved <= end - start &&
    typeof final === "boolean" &&
    (!final || resolved === end - start)
  );
}

function validHistogram(summary: LeaderboardSummary, bins: number): boolean {
  if (!Array.isArray(summary.histogram) || summary.histogram.length !== bins) return false;
  let sum = 0;
  for (const count of summary.histogram) {
    if (!whole(count) || count > summary.scored - sum) return false;
    sum += count;
  }
  return sum === summary.scored;
}

function validPodium(config: LeaderboardConfig, summary: LeaderboardSummary): boolean {
  const { start, end } = seats(config, summary.firstShard, summary.span);
  const used = new Set<number>();
  const podiumBins = new Map<number, number>();
  let previous: LeaderboardEntry | undefined;
  for (const raw of summary.podium as unknown[]) {
    if (
      !validEntry(config, raw, start, end) ||
      used.has(raw.seat) ||
      (previous && compareEntries(previous, raw) >= 0)
    )
      return false;
    const entry = raw;
    const bin = Math.floor(entry.score / config.bucketWidth);
    const count = (podiumBins.get(bin) ?? 0) + 1;
    if (count > (summary.histogram[bin] ?? 0)) return false;
    podiumBins.set(bin, count);
    used.add(entry.seat);
    previous = entry;
  }
  return noHiddenLeaders(config, summary.histogram, podiumBins, previous);
}

/** Any score above the lowest podium bucket must be represented on the podium. */
function noHiddenLeaders(
  config: LeaderboardConfig,
  histogram: number[],
  podiumBins: Map<number, number>,
  last: LeaderboardEntry | undefined,
): boolean {
  if (!last) return true;
  const floor = Math.floor(last.score / config.bucketWidth);
  return histogram.every(
    (count, index) => index <= floor || count === (podiumBins.get(index) ?? 0),
  );
}

function validEntry(
  config: LeaderboardConfig,
  value: unknown,
  start: number,
  end: number,
): value is LeaderboardEntry {
  if (typeof value !== "object" || value === null) return false;
  const { seat, score } = value as LeaderboardEntry;
  return whole(seat) && seat >= start && seat < end && validScore(config, score);
}

/** Merge disjoint siblings only. Never adds retransmits or overlapping coverage twice. */
export function mergeLeaderboardSummaries(
  config: LeaderboardConfig,
  first: LeaderboardSummary,
  second: LeaderboardSummary,
): LeaderboardSummary {
  if (!validLeaderboardSummary(config, first) || !validLeaderboardSummary(config, second))
    throw new Error("Invalid leaderboard summary");
  const [left, right] = first.firstShard < second.firstShard ? [first, second] : [second, first];
  if (
    left.span !== right.span ||
    left.firstShard % (left.span * 2) !== 0 ||
    left.firstShard + left.span !== right.firstShard
  )
    throw new Error("Leaderboard summaries must cover disjoint siblings");
  return {
    key: left.key,
    firstShard: left.firstShard,
    span: left.span * 2,
    resolved: left.resolved + right.resolved,
    scored: left.scored + right.scored,
    final: left.final && right.final,
    histogram: left.histogram.map((value, i) => value + (right.histogram[i] ?? 0)),
    podium: [...left.podium, ...right.podium].sort(compareEntries).slice(0, 3),
  };
}

/** Rank interval for a scoring player. Takes a whole-tree summary, which may be partial. */
export function leaderboardRank(
  config: LeaderboardConfig,
  root: LeaderboardSummary,
  ownScore: number,
  ownSeat?: number,
): LeaderboardRank {
  if (!isRoot(config, root) || !validScore(config, ownScore))
    throw new Error("Invalid leaderboard rank request");
  const pending = config.playerCount - root.resolved;
  const exactIndex = root.podium.findIndex(
    ({ seat, score }) => seat === ownSeat && score === ownScore,
  );
  const bucket = Math.floor(ownScore / config.bucketWidth);
  const above = root.histogram.slice(bucket + 1).reduce((a, b) => a + b, 0);
  const best = exactIndex >= 0 ? exactIndex + 1 : Math.min(config.playerCount, above + 1);
  const uncertain = pending + (exactIndex >= 0 ? 0 : (root.histogram[bucket] ?? 0));
  const worst = Math.min(config.playerCount, best + uncertain);
  return { best, estimate: Math.floor((best + worst) / 2), worst };
}

function isRoot(config: LeaderboardConfig, root: LeaderboardSummary): boolean {
  return (
    validLeaderboardSummary(config, root) &&
    root.firstShard === 0 &&
    root.span === leaderboardRootSpan(config)
  );
}

/**
 * The caller must independently verify the exact root's provenance, completeness and honest
 * computation under its trust model. A complete-looking root alone is not proof.
 */
export function leaderboardWinner(
  config: LeaderboardConfig,
  root: LeaderboardSummary,
  verified: boolean,
): LeaderboardEntry | undefined {
  return verified && isRoot(config, root) && root.final ? root.podium[0] : undefined;
}
