/** Bounded tree aggregation over directed RTChat channels; enrollment is owned by the caller. */
import {
  emptyLeaderboardSummary,
  leaderboardRootSpan,
  mergeLeaderboardSummaries,
  validLeaderboardSummary,
  type LeaderboardConfig,
  type LeaderboardSummary,
} from "./globalLeaderboard";
import type { RtchatClient } from "./rtchatPort";

export interface LeaderboardTreePlacement {
  firstShard: number;
  span: number;
  parent?: string;
  /** A missing child is allowed only for the padded, zero-player end of the tree. */
  left?: string;
  right?: string;
  /** Local participants attached to a leaf can receive the global snapshot. */
  viewers?: ReadonlySet<string>;
}

interface BoardPacket {
  kind: "aggregate" | "snapshot";
  summary: LeaderboardSummary;
}
const prefix = "gopher-board-v1:";
const maxWireChars = 24_000;
export const leaderboardPeerLimit = 10;

export interface LeaderboardRtchatOptions {
  config: LeaderboardConfig;
  client: RtchatClient;
  placement: LeaderboardTreePlacement;
  /** Existing match-level connections, including the tree links, not extra peer slots. */
  peers: ReadonlySet<string>;
  /** Non-resetting window for aggregating arrivals, then broadcasting only the latest. */
  batchWindowMs?: number;
  onSnapshot(summary: LeaderboardSummary): void;
  onConflict?(sender: string): void;
  onError?(error: unknown): void;
}

function parsePacket(config: LeaderboardConfig, raw: unknown): BoardPacket | undefined {
  if (typeof raw !== "string" || raw.length > maxWireChars || !raw.startsWith(prefix)) return;
  try {
    const data: unknown = JSON.parse(raw.slice(prefix.length));
    return decodedPacket(config, data);
  } catch {
    return;
  }
}

function decodedPacket(config: LeaderboardConfig, data: unknown): BoardPacket | undefined {
  if (typeof data !== "object" || data === null || !("kind" in data) || !("summary" in data))
    return;
  if (data.kind !== "aggregate" && data.kind !== "snapshot") return;
  if (!validLeaderboardSummary(config, data.summary)) return;
  return { kind: data.kind, summary: data.summary };
}

function stamp(summary: LeaderboardSummary): string {
  return JSON.stringify([
    summary.key,
    summary.firstShard,
    summary.span,
    summary.resolved,
    summary.scored,
    summary.final,
    summary.histogram,
    summary.podium.map(({ seat, score }) => [seat, score]),
  ]);
}

type Change = "same" | "stale" | "conflict" | "advance";
function change(previous: LeaderboardSummary | undefined, next: LeaderboardSummary): Change {
  if (!previous) return "advance";
  if (stamp(previous) === stamp(next)) return "same";
  if (next.resolved < previous.resolved) return "stale";
  if (previous.final || next.scored < previous.scored) return "conflict";
  if (next.resolved === previous.resolved && next.final === previous.final) return "conflict";
  return "advance";
}

/** Pass only authenticated RTChat names from the independently agreed match manifest. */
export function attachLeaderboardRtchat(options: LeaderboardRtchatOptions): LeaderboardRtchat {
  return new LeaderboardRtchat(options);
}

/**
 * Each relay owns one aligned interval, holds at most two children plus the global snapshot,
 * and forwards only cumulative summaries. The snapshot is a *candidate* final result until
 * the application checks its admission/closure proof. A relay is not a score authority.
 */
export class LeaderboardRtchat {
  private readonly placement: LeaderboardTreePlacement;
  private readonly rootSpan: number;
  private readonly children: ReadonlyMap<string, { firstShard: number; span: number }>;
  private readonly latest = new Map<string, LeaderboardSummary>();
  private readonly padding: LeaderboardSummary[];
  private aggregate: LeaderboardSummary | undefined;
  private snapshot: LeaderboardSummary | undefined;
  private closed = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly batchWindowMs: number;
  private dirtyUp = false;
  private dirtyDown = false;

  constructor(private readonly options: LeaderboardRtchatOptions) {
    this.batchWindowMs = options.batchWindowMs ?? 150;
    if (
      !Number.isInteger(this.batchWindowMs) ||
      this.batchWindowMs < 1 ||
      this.batchWindowMs > 5000
    )
      throw new RangeError("Invalid leaderboard batching window");
    const p = options.placement;
    this.placement = { ...p, ...(p.viewers && { viewers: new Set(p.viewers) }) };
    this.rootSpan = leaderboardRootSpan(options.config);
    const selected = [p.parent, p.left, p.right, ...(p.viewers ?? [])].filter(
      (id): id is string => id !== undefined,
    );
    if (
      options.peers.size > leaderboardPeerLimit ||
      selected.length !== new Set(selected).size ||
      selected.some((id) => !options.peers.has(id))
    )
      throw new Error("Leaderboard placement exceeds its authenticated peer budget");
    this.checkPlacement();
    this.children = this.childIntervals();
    this.padding = this.paddedIntervals();
    options.client.on("chat", this.receive);
  }

  private checkPlacement(): void {
    const { firstShard, span, parent } = this.placement;
    const interval = emptyLeaderboardSummary(this.options.config, firstShard, span);
    if (!validLeaderboardSummary(this.options.config, interval))
      throw new Error("Invalid leaderboard interval");
    if ((span === this.rootSpan) === Boolean(parent))
      throw new Error("Only the root can omit its parent");
  }

  private childIntervals(): ReadonlyMap<string, { firstShard: number; span: number }> {
    const { firstShard, span, left, right } = this.placement;
    if (span === 1 && (left !== undefined || right !== undefined))
      throw new Error("Leaderboard leaf cannot have aggregation children");
    const children = new Map<string, { firstShard: number; span: number }>();
    if (left !== undefined) children.set(left, { firstShard, span: span / 2 });
    if (right !== undefined)
      children.set(right, { firstShard: firstShard + span / 2, span: span / 2 });
    return children;
  }

  private paddedIntervals(): LeaderboardSummary[] {
    const { firstShard, span, left, right } = this.placement;
    if (span === 1) return [];
    const half = span / 2;
    return [
      ...(left === undefined ? [this.emptyChild(firstShard, half)] : []),
      ...(right === undefined ? [this.emptyChild(firstShard + half, half)] : []),
    ];
  }

  private emptyChild(firstShard: number, span: number): LeaderboardSummary {
    const summary = emptyLeaderboardSummary(this.options.config, firstShard, span);
    if (!summary.final) throw new Error("A real shard needs a child connection");
    return summary;
  }

  /** Call after local scores change. An incomplete leaf cannot certify a winner. */
  publishLocal(summary: LeaderboardSummary): boolean {
    const { firstShard, span } = this.placement;
    if (this.closed || span !== 1 || summary.firstShard !== firstShard || summary.span !== 1)
      return false;
    if (!validLeaderboardSummary(this.options.config, summary)) return false;
    return this.publishAggregate(summary);
  }

  /** Resend bounded state on link recovery or a low-frequency repair tick. */
  refresh(peer?: string): void {
    if (this.closed) return;
    this.sendUp(peer);
    this.sendDown(peer);
  }

  private sendUp(peer?: string): void {
    const { parent } = this.placement;
    if (this.aggregate && parent && (!peer || parent === peer))
      this.send(parent, "aggregate", this.aggregate);
  }

  private sendDown(peer?: string): void {
    const { viewers } = this.placement;
    if (!this.snapshot) return;
    for (const target of [...this.children.keys(), ...(viewers ?? [])])
      if (!peer || target === peer) this.send(target, "snapshot", this.snapshot);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.options.client.off("chat", this.receive);
    clearTimeout(this.timer);
    this.latest.clear();
    this.aggregate = undefined;
    this.snapshot = undefined;
  }

  private receive = (raw: unknown, sender: unknown): void => {
    if (this.closed || typeof sender !== "string") return;
    const fromParent = sender === this.placement.parent;
    const child = this.children.get(sender);
    if (!child && !fromParent) return;
    const packet = parsePacket(this.options.config, raw);
    if (!packet) return;
    if (fromParent) this.receiveParent(sender, packet);
    else if (child) this.receiveAggregate(sender, packet, child);
  };

  private receiveAggregate(
    sender: string,
    { kind, summary }: BoardPacket,
    child: { firstShard: number; span: number },
  ): void {
    if (
      kind !== "aggregate" ||
      summary.firstShard !== child.firstShard ||
      summary.span !== child.span
    )
      return;
    this.receiveChild(sender, summary);
  }

  private receiveParent(sender: string, { kind, summary }: BoardPacket): void {
    if (kind === "snapshot" && summary.firstShard === 0 && summary.span === this.rootSpan)
      this.publishSnapshot(summary, sender);
  }

  private receiveChild(sender: string, summary: LeaderboardSummary): void {
    const step = change(this.latest.get(sender), summary);
    if (step === "conflict") this.options.onConflict?.(sender);
    if (step !== "advance") return;
    this.latest.set(sender, summary);
    const parts = [...this.children].map(
      ([peer, { firstShard, span }]) =>
        this.latest.get(peer) ?? emptyLeaderboardSummary(this.options.config, firstShard, span),
    );
    parts.push(...this.padding);
    const [first, second] = parts;
    if (first && second) {
      this.publishAggregate(mergeLeaderboardSummaries(this.options.config, first, second));
    }
  }

  private publishAggregate(summary: LeaderboardSummary): boolean {
    if (change(this.aggregate, summary) !== "advance") return false;
    this.aggregate = summary;
    const { parent } = this.placement;
    if (parent) {
      this.dirtyUp = true;
      this.schedule();
    } else this.publishSnapshot(summary);
    return true;
  }

  private publishSnapshot(summary: LeaderboardSummary, sender?: string): void {
    const step = change(this.snapshot, summary);
    if (step === "conflict" && sender) this.options.onConflict?.(sender);
    if (step !== "advance") return;
    this.snapshot = summary;
    this.options.onSnapshot(summary);
    this.dirtyDown = true;
    this.schedule();
  }

  private schedule(): void {
    this.timer ??= setTimeout(() => {
      this.timer = undefined;
      this.flush();
    }, this.batchWindowMs);
  }

  private flush(): void {
    const { dirtyUp, dirtyDown } = this;
    this.dirtyUp = false;
    this.dirtyDown = false;
    if (dirtyUp) this.sendUp();
    if (dirtyDown) this.sendDown();
  }

  private send(target: string, kind: BoardPacket["kind"], summary: LeaderboardSummary): void {
    const raw = prefix + JSON.stringify({ kind, summary });
    if (raw.length > maxWireChars) {
      this.options.onError?.(new Error("Leaderboard summary exceeds wire budget"));
      return;
    }
    try {
      this.options.client.sendOverRTC("chat", raw, target);
    } catch (error) {
      this.options.onError?.(error);
    }
  }
}
