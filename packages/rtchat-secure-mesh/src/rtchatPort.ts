/** Adapter for RTChat's directed chat transport; the caller pins and authenticates link identities. */
import { MeshBatcher } from "./batcher";
import { MeshPacer, type MeshBackpressure, type MeshSendBudget } from "./pacing";
import { decodeBatch } from "./wire";
import type { MeshDecision, SecureMesh } from "./secureMesh";

export interface RtchatClient {
  on(event: "chat", callback: (packet: unknown, sender: unknown) => void): unknown;
  off(event: "chat", callback: (packet: unknown, sender: unknown) => void): unknown;
  sendOverRTC(channel: "chat", packet: string, target: string): unknown;
}

export interface RtchatMeshOptions {
  client: RtchatClient;
  mesh: SecureMesh;
  authenticatedSeat(sender: string): string | undefined;
  authenticatedTarget(seat: string): string | undefined;
  onDecision(decision: MeshDecision, from: string): void;
  onError(error: unknown): void;
  neighbors?: ReadonlySet<string>;
  maxRecordsPerBatch?: number;
  batchWindowMs?: number;
  pacing?: {
    budget: MeshSendBudget;
    canSend?(seat: string, packetBytes: number): boolean;
    onDeferred(seat: string, packet: string, reason: MeshBackpressure): void;
  };
}

export interface RtchatMeshPort {
  send(seat: string, envelopes: readonly string[], urgent?: boolean): boolean;
  flush(seat: string): void;
  setSendRate(bytesPerSecond: number): boolean;
  readonly queuedBytes: number;
  close(): void;
}

type Inbound = { from: string; batch: readonly string[] };

export function attachRtchatMesh(options: RtchatMeshOptions): RtchatMeshPort {
  let closed = false;
  const pending: Inbound[] = [];
  const active = new Set<string>();
  const { client, mesh, pacing } = options;
  const neighbors = options.neighbors && new Set(options.neighbors);
  if (neighbors && neighbors.size > 8) throw new RangeError("At most eight mesh neighbors");
  const admitted = (seat: string) => !neighbors || neighbors.has(seat);
  function deliver(seat: string, packet: string): void {
    try {
      const target = options.authenticatedTarget(seat);
      if (target) client.sendOverRTC("chat", packet, target);
      else options.onError(new Error("Authenticated destination disconnected before flush"));
    } catch (error) {
      options.onError(error);
    }
  }
  const pacer =
    pacing &&
    new MeshPacer(pacing.budget, {
      deliver,
      defer(seat, packet, reason) {
        pacing.onDeferred(seat, packet, reason);
      },
      capacity(seat, packetBytes) {
        return pacing.canSend?.(seat, packetBytes) ?? true;
      },
    });
  const outbox = new MeshBatcher(
    (seat, packet) => {
      if (pacer) pacer.enqueue(seat, packet);
      else deliver(seat, packet);
    },
    options.maxRecordsPerBatch,
    options.batchWindowMs,
  );

  const isClosed = () => closed;
  async function processBatch({ from, batch }: Inbound): Promise<void> {
    for (const raw of batch) {
      if (closed) return;
      const decision = await mesh.receive(raw, from);
      if (!isClosed()) options.onDecision(decision, from);
    }
  }
  function pump(): void {
    while (!closed && active.size < 4) {
      const index = pending.findIndex(({ from }) => !active.has(from));
      if (index < 0) return;
      const task = pending.splice(index, 1)[0];
      if (!task) return;
      active.add(task.from);
      void processBatch(task)
        .catch((error: unknown) => {
          options.onError(error);
        })
        .finally(() => {
          active.delete(task.from);
          pump();
        });
    }
  }
  const receive = (packet: unknown, sender: unknown) => {
    if (closed || typeof sender !== "string" || pending.length >= 24) return;
    const from = options.authenticatedSeat(sender);
    if (!from || !admitted(from) || pending.filter((task) => task.from === from).length >= 4)
      return;
    const batch = decodeBatch(packet);
    if (!batch.length) return;
    pending.push({ from, batch });
    pump();
  };
  client.on("chat", receive);
  return {
    send(seat, envelopes, urgent) {
      return (
        !closed &&
        admitted(seat) &&
        Boolean(options.authenticatedTarget(seat)) &&
        outbox.add(seat, envelopes, urgent)
      );
    },
    flush(seat) {
      outbox.flush(seat);
    },
    setSendRate(bytesPerSecond) {
      if (!pacer || closed) return false;
      pacer.setRate(bytesPerSecond);
      return true;
    },
    get queuedBytes() {
      return pacer?.queuedBytes ?? 0;
    },
    close() {
      if (closed) return;
      closed = true;
      pending.length = 0;
      outbox.close();
      pacer?.close();
      client.off("chat", receive);
    },
  };
}
