/** Discovery retries are bounded and won't disconnect an active game or a working peer. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoomDiscovery } from "./roomDiscovery";

afterEach(() => {
  vi.useRealTimers();
});

describe("room discovery retries", () => {
  it("backs off three times, then leaves a manual retry available", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const status = vi.fn();
    const discovery = new RoomDiscovery(status);
    const advance = (ms: number) => {
      vi.advanceTimersByTime(ms);
      return discovery.tick(true);
    };
    for (const delay of [2_000, 4_000, 8_000]) {
      expect(advance(15_001)).toBe(false);
      expect(status).toHaveBeenLastCalledWith(expect.stringContaining("offline"), true);
      expect(advance(delay - 1)).toBe(false);
      expect(advance(1)).toBe(true);
    }
    expect(advance(15_001)).toBe(false);
    expect(advance(60_000)).toBe(false);
    discovery.resetBudget();
    discovery.begin();
    expect(advance(15_001)).toBe(false);
    expect(advance(2_000)).toBe(true);
  });

  it("gives the foreground room priority through discovery, a slow peer and retry", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const discovery = new RoomDiscovery(vi.fn());
    expect(discovery.waitingForRoom()).toBe(true);
    discovery.presence("online", undefined);
    expect(discovery.waitingForRoom()).toBe(true);
    vi.advanceTimersByTime(5_000);
    expect(discovery.waitingForRoom()).toBe(false);
    discovery.presence("connecting", "GSslow");
    vi.advanceTimersByTime(14_000);
    expect(discovery.waitingForRoom()).toBe(true);
    vi.advanceTimersByTime(2_000);
    discovery.tick(true);
    expect(discovery.waitingForRoom()).toBe(true);
    discovery.presence("peer", "GSslow");
    expect(discovery.waitingForRoom()).toBe(false);
    discovery.presence("lost", "GSslow");
    expect(discovery.waitingForRoom()).toBe(true);
    discovery.begin();
    expect(discovery.waitingForRoom()).toBe(true);
  });

  it("never tears down a working peer for a pending one", () => {
    vi.useFakeTimers();
    const discovery = new RoomDiscovery(vi.fn());
    discovery.presence("online", undefined);
    discovery.presence("peer", "GSalreadyhere");
    discovery.presence("connecting", "GSstilltrying");
    vi.advanceTimersByTime(15_001);
    expect(discovery.tick(false)).toBe(false);
    vi.advanceTimersByTime(2_000);
    expect(discovery.tick(false)).toBe(false);
    expect(discovery.tick(true)).toBe(false);
    discovery.presence("peer", "GSstilltrying");
    expect(discovery.warning).toBeUndefined();
  });
});
