/** A small reconnect budget for an idle lobby, independent of its shared event log. */
import type { DiscoverySignal } from "./peer";

const timeoutMs = 15_000;
const backoffMs = [2_000, 4_000, 8_000] as const;
const message = {
  broker: "Room discovery is offline. Retry the connection.",
  peer: "Found a player, but couldn’t connect. Try again or switch networks.",
} as const;
type Failure = keyof typeof message;

export class RoomDiscovery {
  warning?: Failure | undefined;
  private readonly pending = new Map<string, number>();
  private readonly linked = new Set<string>();
  private startedAt = Date.now();
  private online = false;
  private retries = 0;
  private scheduled?: { at: number } | undefined;
  private reported = false;

  constructor(private readonly status: (message: string, retry?: boolean) => void) {}

  begin(): void {
    this.startedAt = Date.now();
    this.online = false;
    this.pending.clear();
    this.linked.clear();
    this.scheduled = undefined;
    this.reported = false;
  }

  /** A peer retry uses the existing broker and keeps each native WebRTC attempt intact. */
  continuePeers(now = Date.now()): void {
    this.startedAt = now;
    this.scheduled = undefined;
    this.reported = false;
    for (const peer of this.pending.keys()) this.pending.set(peer, now);
  }

  resetBudget(): void {
    this.retries = 0;
  }

  presence(kind: DiscoverySignal, sender: string | undefined): void {
    if (kind === "online") {
      this.online = true;
      if (this.warning === "broker" && !this.pending.size) this.recovered();
    } else if (kind === "peer") {
      this.linkAvailable(sender);
    } else if (sender && (kind === "connecting" || this.linked.delete(sender))) {
      this.notePending(sender);
    }
  }

  private linkAvailable(sender: string | undefined): void {
    if (sender) {
      this.pending.delete(sender);
      this.linked.add(sender);
    }
    if (!this.pending.size) this.recovered();
  }

  private notePending(sender: string): void {
    if (!this.pending.has(sender) && this.pending.size < 128) this.pending.set(sender, Date.now());
  }

  private recovered(): void {
    if (this.warning) this.status("");
    this.warning = undefined;
    this.scheduled = undefined;
    this.reported = false;
    this.resetBudget();
  }

  fail(kind: Failure, now = Date.now()): void {
    if (this.reported) return;
    this.warning = kind;
    this.reported = true;
    this.status(message[kind], true);
    const delay = backoffMs[this.retries];
    if (delay !== undefined) this.scheduled = { at: now + delay };
  }

  private failureAt(now: number): Failure | undefined {
    if (!this.online && now - this.startedAt > timeoutMs) return "broker";
    if ([...this.pending.values()].some((at) => now - at > timeoutMs)) return "peer";
    if (this.warning === "peer" && now - this.startedAt > timeoutMs) return "peer";
    return undefined;
  }

  tick(idleLobby: boolean, now = Date.now()): boolean {
    const failure = this.failureAt(now);
    if (failure) this.fail(failure, now);
    if (!idleLobby || this.linked.size || !this.scheduled || now < this.scheduled.at) return false;
    this.retries += 1;
    this.scheduled = undefined;
    return true;
  }
}
