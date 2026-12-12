/** Pace already-encoded batches with a device-wide token bucket and bounded, fair queues. */
import { bytes, meshLimits } from "./wire";

export type MeshBackpressure = "queue-full" | "stale" | "closed";
export interface MeshSendBudget {
  bytesPerSecond: number;
  burstBytes: number;
  queueBytes: number;
  maxAgeMs: number;
}
type Entry = { seat: string; packet: string; size: number; queuedAt: number };
type Hooks = {
  deliver(seat: string, packet: string): void;
  defer(seat: string, packet: string, reason: MeshBackpressure): void;
  capacity(seat: string, bytes: number): boolean;
};

function validate(budget: MeshSendBudget): void {
  range(budget.bytesPerSecond, 1, 100_000_000);
  range(budget.burstBytes, meshLimits.batchBytes, 1024 * 1024);
  range(budget.queueBytes, meshLimits.batchBytes, 8 * 1024 * 1024);
  range(budget.maxAgeMs, 20, 30_000);
}
function range(value: number, min: number, max: number): void {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw new RangeError("Invalid outbound mesh budget");
}

export class MeshPacer {
  private readonly lanes = new Map<string, Entry[]>();
  private budget: MeshSendBudget;
  private pending = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private tokens: number;
  private last = performance.now();
  private closed = false;
  private draining = false;
  private turn = 0;

  constructor(
    budget: MeshSendBudget,
    private readonly hooks: Hooks,
  ) {
    validate(budget);
    this.budget = { ...budget };
    this.tokens = budget.burstBytes;
  }

  /** Update an estimate of available upload without changing peer connections. */
  setRate(bytesPerSecond: number): void {
    range(bytesPerSecond, 1, 100_000_000);
    this.credit();
    this.budget = { ...this.budget, bytesPerSecond };
    this.wake();
  }

  get queuedBytes(): number {
    return this.pending;
  }

  enqueue(seat: string, packet: string): void {
    if (this.closed) {
      this.hooks.defer(seat, packet, "closed");
      return;
    }
    const size = bytes.encode(packet).length;
    if (size < 1 || size > this.budget.burstBytes || this.pending + size > this.budget.queueBytes) {
      this.hooks.defer(seat, packet, "queue-full");
      return;
    }
    const lane = this.lanes.get(seat) ?? [];
    lane.push({ seat, packet, size, queuedAt: performance.now() });
    this.lanes.set(seat, lane);
    this.pending += size;
    this.wake();
  }

  private credit(): void {
    const now = performance.now();
    const elapsed = Math.max(0, now - this.last);
    this.tokens = Math.min(
      this.budget.burstBytes,
      this.tokens + (elapsed * this.budget.bytesPerSecond) / 1000,
    );
    this.last = now;
  }

  private take(lane: Entry[], entry: Entry): void {
    lane.shift();
    this.pending -= entry.size;
    if (!lane.length) this.lanes.delete(entry.seat);
  }

  private tryOne(lane: Entry[]): void {
    const entry = lane[0];
    if (!entry) return;
    if (performance.now() - entry.queuedAt >= this.budget.maxAgeMs) {
      this.take(lane, entry);
      this.hooks.defer(entry.seat, entry.packet, "stale");
    } else if (this.tokens >= entry.size && this.hooks.capacity(entry.seat, entry.size)) {
      this.take(lane, entry);
      this.tokens -= entry.size;
      this.hooks.deliver(entry.seat, entry.packet);
    }
  }

  private drain(): void {
    if (this.closed || this.draining) return;
    this.draining = true;
    this.credit();
    try {
      let before = -1;
      while (this.pending && this.pending !== before && !this.isClosed()) {
        before = this.pending;
        this.serviceLanes();
      }
    } finally {
      this.draining = false;
      this.schedule();
    }
  }

  private isClosed(): boolean {
    return this.closed;
  }

  private serviceLanes(): void {
    const lanes = [...this.lanes.values()];
    const start = this.turn++ % lanes.length;
    for (const lane of [...lanes.slice(start), ...lanes.slice(0, start)]) {
      if (this.isClosed()) break;
      this.tryOne(lane);
    }
  }

  private schedule(): void {
    if (this.closed || !this.pending || this.timer !== undefined) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.drain();
    }, 20);
  }

  private wake(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.drain();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    const remaining = [...this.lanes.values()].flat();
    this.lanes.clear();
    this.pending = 0;
    for (const item of remaining) this.hooks.defer(item.seat, item.packet, "closed");
  }
}
