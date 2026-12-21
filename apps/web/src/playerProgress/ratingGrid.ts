/** Serverless, deployment-wide rating grid; no matchmaking or gameplay state joins this mesh. */
import { sharedDeploymentScope } from "../deploymentScope";
import { ScoreMeshTransport } from "../scoreMeshTransport";
import { digestSha256 } from "../sha256";
import { historyGeneration } from "./historyDb";
import { supplementalIdle } from "../supplementalBudget";
import { ownRating, rememberPeerRatings, storedPeerRatings } from "./peerRatings";
import { readRatingSummary } from "./ratingSummary";
import {
  decodeGridRatings,
  ratingPage,
  gridRatingPrefix,
  RatingGridState,
  ratingPeriod,
  ratingPeriodTime,
  type RatingPublication,
} from "./ratingGridState";

const cells = 16;
const syncMs = 29_000;
const flushMs = 1_000;
const electionMs = 2_000;
const maxBurst = 24;
const maxIncoming = 8;
const snapshotMinMs = 2_000;
const maxQueued = 256;
const freezeMs = 60_000;

async function scope(): Promise<string> {
  const url = sharedDeploymentScope(new URL(import.meta.env.BASE_URL, location.origin).href);
  const hash = await digestSha256(new TextEncoder().encode(url));
  const id = Array.from(hash.slice(0, 12), (value) => value.toString(16).padStart(2, "0")).join("");
  return "mrtchat/gopher-ratings-grid-v1/" + id;
}

function idToCell(id: string): number {
  return Number.parseInt(id.slice(0, 4), 16) % cells;
}

class RatingGrid {
  private readonly state = new RatingGridState();
  private readonly pending = new Map<string, RatingPublication>();
  private readonly received = new Map<string, number>();
  private readonly incoming = new Map<string, string>();
  private cancelIncoming?: (() => void) | undefined;
  private cancelFlush?: (() => void) | undefined;
  private cancelRepair?: (() => void) | undefined;
  private repairTimer?: number | undefined;
  private snapshotIndex = 0;
  private lastSnapshot = 0;
  private cell: ScoreMeshTransport | undefined;
  private bridge: ScoreMeshTransport | undefined;
  private bridging = false;
  private stopped = false;
  private flush?: number | undefined;
  private lastRead = -1;
  private lastPublish = 0;
  private lastEpoch = 0;
  private readonly created = Date.now();
  private readonly election = window.setInterval(() => {
    this.elect();
  }, electionMs);
  private readonly pulse = window.setInterval(() => {
    this.sync();
  }, syncMs);

  private constructor(
    private readonly prefix: string,
    private readonly id: string,
    private readonly canPublish: () => boolean,
    private readonly archive: ((rows: readonly RatingPublication[]) => void) | undefined,
    private readonly signal: AbortSignal,
    private readonly allowed: () => boolean,
  ) {}

  static async open(
    id: string,
    signal: AbortSignal,
    canPublish: () => boolean,
    archive?: (rows: readonly RatingPublication[]) => void,
    allowed: () => boolean = () => true,
  ): Promise<void> {
    const prefix = await scope();
    if (signal.aborted || !allowed()) return;
    const grid = new RatingGrid(prefix, id, canPublish, archive, signal, allowed);
    signal.addEventListener(
      "abort",
      () => {
        grid.close();
      },
      { once: true },
    );
    try {
      const cell = await grid.link(prefix + "/cell/" + String(idToCell(id)));
      if (!grid.active()) cell.close();
      else {
        grid.cell = cell;
        grid.state.merge(
          storedPeerRatings(Date.now()).map(({ seen, details, ...rating }) => ({
            period: ratingPeriod(seen),
            rating,
            ...(details && { details }),
          })),
        );
        grid.refreshOwn();
      }
    } catch {
      grid.close();
    }
  }

  private link(topic: string): Promise<ScoreMeshTransport> {
    return ScoreMeshTransport.connect(
      topic,
      this.id,
      (raw, sender) => {
        this.receive(raw, sender);
      },
      (event) => {
        if (event === "peer") this.repair();
      },
      2,
      this.signal,
    );
  }

  private active(): boolean {
    return !this.stopped && !this.signal.aborted && this.allowed();
  }

  private elect(): void {
    if (!this.cell || !this.active() || Date.now() - this.created < electionMs * 2) return;
    if (!this.cell.isBridge()) {
      this.bridge?.close();
      this.bridge = undefined;
    } else if (!this.bridging && !this.bridge) {
      this.bridging = true;
      void this.link(this.prefix + "/bridge")
        .then((bridge) => {
          if (!this.active() || !this.cell?.isBridge()) bridge.close();
          else this.bridge = bridge;
        })
        .catch(() => {
          // Cell synchronization stays available; retry the bridge on a later election.
        })
        .finally(() => {
          this.bridging = false;
        });
    }
  }

  private send(message: string): void {
    if (!this.active()) return;
    this.cell?.sendSupplemental(message);
    this.bridge?.sendSupplemental(message);
  }

  private schedule(delta: readonly RatingPublication[]): void {
    for (const row of delta) {
      if (this.pending.size >= maxQueued && !this.pending.has(row.rating.profile)) break;
      this.pending.set(row.rating.profile, row);
    }
    if (this.pending.size > 0 && this.flush === undefined && !this.cancelFlush)
      this.flush = window.setTimeout(() => {
        this.flush = undefined;
        this.cancelFlush = supplementalIdle(
          () => {
            this.flushPending();
          },
          () => this.active(),
        );
      }, flushMs);
  }

  private flushPending(): void {
    this.cancelFlush = undefined;
    const batch = [...this.pending.values()].slice(0, maxBurst);
    const page = ratingPage(batch);
    for (const row of batch.slice(0, Math.max(page.count, 1)))
      this.pending.delete(row.rating.profile);
    if (page.count) this.send(page.message);
    this.schedule([]);
  }

  private receive(raw: unknown, sender: string): void {
    if (typeof raw !== "string" || raw.length > 95_000 || !raw.startsWith(gridRatingPrefix)) return;
    if (!this.active() || this.incoming.size >= maxIncoming) return;
    const now = Date.now();
    if (now - (this.received.get(sender) ?? 0) < flushMs) return;
    if (this.received.size > 128) this.received.clear();
    this.received.set(sender, now);
    this.incoming.set(sender, raw);
    this.cancelIncoming ??= supplementalIdle(
      () => {
        this.readIncoming();
      },
      () => this.active(),
    );
  }

  private readIncoming(): void {
    this.cancelIncoming = undefined;
    const packet = this.incoming.entries().next().value;
    if (!packet || !this.active()) return;
    const [sender, raw] = packet;
    this.incoming.delete(sender);
    const delta = this.state.merge(decodeGridRatings(raw, Date.now()));
    if (delta.length) {
      rememberPeerRatings(
        delta.map(({ period, rating, details }) => ({
          ...rating,
          seen: ratingPeriodTime(period),
          ...(details && { details }),
        })),
      );
      this.schedule(delta);
      this.archive?.(delta);
    }
    if (this.incoming.size)
      this.cancelIncoming = supplementalIdle(
        () => {
          this.readIncoming();
        },
        () => this.active(),
      );
  }

  private repair(): void {
    if (!this.active() || this.repairTimer !== undefined || this.cancelRepair) return;
    this.repairTimer = window.setTimeout(
      () => {
        this.repairTimer = undefined;
        this.cancelRepair = supplementalIdle(
          () => {
            this.cancelRepair = undefined;
            this.sendSnapshot();
          },
          () => this.active(),
        );
      },
      Math.max(0, snapshotMinMs - (Date.now() - this.lastSnapshot)),
    );
  }

  private sendSnapshot(): void {
    if (!this.active()) return;
    const snapshot = this.state.snapshot(Date.now());
    if (!snapshot.length) return;
    this.lastSnapshot = Date.now();
    // Rotate through small repair pages rather than resending the full store to every edge.
    if (this.snapshotIndex >= snapshot.length) this.snapshotIndex = 0;
    const page = ratingPage(snapshot.slice(this.snapshotIndex, this.snapshotIndex + maxBurst));
    this.snapshotIndex += Math.max(page.count, 1);
    if (page.count) this.send(page.message);
  }

  private refreshOwn(): void {
    const now = Date.now();
    const at = ratingPeriod(now);
    const generation = historyGeneration();
    if (!this.active() || !this.canPublish() || now - this.lastPublish < freezeMs) return;
    if (generation === this.lastRead && this.lastEpoch === at) return;
    this.lastPublish = now;
    void readRatingSummary()
      .then((value) => {
        if (!value || !this.active() || !this.canPublish()) return;
        this.lastRead = generation;
        this.lastEpoch = at;
        const rating = ownRating(value.rating, value.shots);
        if (rating)
          this.schedule(this.state.publish({ period: at, rating, details: value.details }));
      })
      .catch(() => {
        // A failing browser journal must not stop relaying other players' samples.
      });
  }

  private sync(): void {
    this.refreshOwn();
    this.repair();
  }

  private close(): void {
    this.stopped = true;
    window.clearInterval(this.election);
    window.clearInterval(this.pulse);
    window.clearTimeout(this.flush);
    window.clearTimeout(this.repairTimer);
    this.cancelIncoming?.();
    this.cancelFlush?.();
    this.cancelRepair?.();
    this.incoming.clear();
    this.pending.clear();
    this.cell?.close();
    this.bridge?.close();
  }
}

/** One deployment-specific grid; disconnected and explicitly offline games create no links. */
export async function connectRatingGrid(
  id: string,
  signal: AbortSignal,
  canPublish: () => boolean,
  archive?: (rows: readonly RatingPublication[]) => void,
  allowed?: () => boolean,
): Promise<void> {
  await RatingGrid.open(id, signal, canPublish, archive, allowed);
}
