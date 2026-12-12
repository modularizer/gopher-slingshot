/** Coalesce relay messages per destination without delaying urgent control messages. */
import { bytes, defaultBatchItems, encodeBatch, meshLimits, meshPrefix } from "./wire";

type Outbox = { size: number; items: string[]; timer: ReturnType<typeof setTimeout> };
const framing = meshPrefix.length + 2;

export class MeshBatcher {
  private readonly boxes = new Map<string, Outbox>();
  constructor(
    private readonly deliver: (seat: string, packet: string) => void,
    private readonly recordLimit = defaultBatchItems,
    private readonly windowMs = 100,
  ) {
    if (
      !Number.isSafeInteger(recordLimit) ||
      recordLimit < 1 ||
      recordLimit > meshLimits.batchItems
    )
      throw new RangeError("Invalid per-batch record limit");
    if (!Number.isSafeInteger(windowMs) || windowMs < 0 || windowMs > 1000)
      throw new RangeError("Invalid batch window");
  }

  add(seat: string, envelopes: readonly string[], urgent = false): boolean {
    if (envelopes.length > meshLimits.batchItems || envelopes.length === 0) return false;
    const encoded = envelopes.map((item) => bytes.encode(JSON.stringify(item)).length);
    if (encoded.some((length) => length + framing > meshLimits.batchBytes)) return false;
    for (let i = 0; i < envelopes.length; i++) {
      const envelope = envelopes[i];
      const length = encoded[i];
      if (envelope === undefined || length === undefined) return false;
      if (!this.addOne(seat, envelope, length)) return false;
    }
    if (urgent) this.flush(seat);
    return true;
  }

  private addOne(seat: string, envelope: string, length: number): boolean {
    const current = this.boxes.get(seat);
    if (current && current.size + length + 1 > meshLimits.batchBytes) this.flush(seat);
    let box = this.boxes.get(seat);
    if (!box) {
      if (this.boxes.size >= meshLimits.seats) return false;
      box = {
        size: framing,
        items: [],
        timer: setTimeout(() => {
          this.flush(seat);
        }, this.windowMs),
      };
      this.boxes.set(seat, box);
    }
    box.size += length + Number(box.items.length > 0);
    box.items.push(envelope);
    if (box.items.length >= this.recordLimit) this.flush(seat);
    return true;
  }

  flush(seat: string): void {
    const box = this.boxes.get(seat);
    if (!box) return;
    clearTimeout(box.timer);
    this.boxes.delete(seat);
    this.deliver(seat, encodeBatch(box.items));
  }

  close(): void {
    for (const box of this.boxes.values()) clearTimeout(box.timer);
    this.boxes.clear();
  }
}
