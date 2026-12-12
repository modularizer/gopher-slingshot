/** Exercise bandwidth, memory, and slow-neighbor isolation with a deterministic clock. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MeshPacer } from "./pacing";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});
const budget = { bytesPerSecond: 10_000, burstBytes: 16_384, queueBytes: 17_000, maxAgeMs: 3000 };

function harness(blocked: Set<string> = new Set()) {
  const deliver = vi.fn();
  const defer = vi.fn();
  const port = new MeshPacer(budget, { deliver, defer, capacity: (name) => !blocked.has(name) });
  return { port, deliver, defer };
}

describe("device-wide mesh pacing", () => {
  it("paces actual UTF-8 bytes across destinations and respects a changed rate", () => {
    const { port, deliver } = harness();
    port.enqueue("a", "x".repeat(16_384));
    port.enqueue("b", "é".repeat(2000));
    expect(port.queuedBytes).toBe(4000);
    vi.advanceTimersByTime(100);
    expect(deliver).toHaveBeenCalledTimes(1);
    port.setRate(30_000);
    vi.advanceTimersByTime(100);
    expect(deliver).toHaveBeenCalledTimes(2);
    expect(port.queuedBytes).toBe(0);
    port.close();
  });

  it("lets healthy neighbors proceed and reports backpressure to the repair layer", () => {
    const { port, deliver, defer } = harness(new Set(["blocked"]));
    port.enqueue("blocked", "x".repeat(16_384));
    port.enqueue("healthy", "works");
    port.enqueue("blocked", "also blocked".repeat(100));
    expect(deliver).toHaveBeenCalledWith("healthy", "works");
    expect(port.queuedBytes).toBe(16_384);
    expect(defer).toHaveBeenCalledWith("blocked", expect.any(String), "queue-full");
    vi.advanceTimersByTime(3020);
    expect(port.queuedBytes).toBe(0);
    expect(defer).toHaveBeenLastCalledWith("blocked", expect.any(String), "stale");
    port.close();
  });

  it("does not emit retained packets after close", () => {
    const { port, deliver, defer } = harness(new Set(["a"]));
    port.enqueue("a", "one");
    port.close();
    vi.advanceTimersByTime(4000);
    expect(defer).toHaveBeenCalledWith("a", "one", "closed");
    expect(deliver).not.toHaveBeenCalled();
  });
});
