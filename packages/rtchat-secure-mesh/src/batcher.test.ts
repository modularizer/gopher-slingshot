/** Exercise timed and urgent batching and the directed RTChat adapter contract. */
import { describe, expect, it, vi } from "vitest";
import { MeshBatcher } from "./batcher";
import { attachRtchatMesh, generateMeshIdentity, SecureMesh, type RtchatClient } from "./index";
import { decodeBatch } from "./wire";

describe("score batches", () => {
  it("groups messages only for the same neighbor, with an immediate scheduled-event path", () => {
    vi.useFakeTimers();
    try {
      const delivered = vi.fn<(to: string, batch: string) => void>();
      const box = new MeshBatcher(delivered);
      box.add("a", ["score1"]);
      box.add("a", ["score2"]);
      box.add("b", ["other"]);
      vi.advanceTimersByTime(99);
      expect(delivered).not.toHaveBeenCalled();
      box.add("a", ["start"], true);
      expect(delivered.mock.calls.map(([seat, batch]) => [seat, decodeBatch(batch)])).toEqual([
        ["a", ["score1", "score2", "start"]],
      ]);
      vi.advanceTimersByTime(1);
      expect(delivered.mock.calls.at(-1)?.[0]).toBe("b");
      box.add("b", ["not delivered"]);
      box.close();
      vi.advanceTimersByTime(100);
      expect(delivered).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not restart a configured deadline when later scores arrive", () => {
    vi.useFakeTimers();
    try {
      const delivered = vi.fn();
      const box = new MeshBatcher(delivered, 32, 75);
      box.add("a", ["first"]);
      vi.advanceTimersByTime(74);
      box.add("a", ["second"]);
      expect(delivered).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(delivered).toHaveBeenCalledTimes(1);
      box.close();
    } finally {
      vi.useRealTimers();
    }
  });

  it("flushes the size boundary rather than sending an oversized packet", () => {
    const sent: string[] = [];
    const box = new MeshBatcher((_seat, packet) => {
      sent.push(packet);
    });
    const payload = "x".repeat(6000);
    box.add("a", [payload, payload, payload], true);
    expect(sent.map((packet) => decodeBatch(packet).length)).toEqual([2, 1]);
    expect(box.add("b", ["x".repeat(20_000)])).toBe(false);
  });

  it("delivers a signed packet only when RTChat resolves an authenticated neighbor", async () => {
    const keys = await Promise.all([generateMeshIdentity(), generateMeshIdentity()]);
    const [a, b] = keys;
    const roster = new Map([
      ["a", a.publicKey],
      ["b", b.publicKey],
    ]);
    const src = await SecureMesh.open({
      self: "a",
      epoch: "test",
      roster,
      privateKey: a.privateKey,
    });
    const dst = await SecureMesh.open({
      self: "b",
      epoch: "test",
      roster,
      privateKey: b.privateKey,
    });
    let inbox: ((packet: unknown, sender: unknown) => void) | undefined;
    const client: RtchatClient = {
      on(_event, fn) {
        inbox = fn;
      },
      off() {
        inbox = undefined;
      },
      sendOverRTC(_channel, packet, target) {
        if (target === "rt-b") inbox?.(packet, "rt-a");
      },
    };
    const done = vi.fn();
    const errors = vi.fn();
    const target = attachRtchatMesh({
      client,
      mesh: dst,
      authenticatedSeat: (name) => (name === "rt-a" ? "a" : undefined),
      authenticatedTarget: () => undefined,
      onDecision: done,
      onError: errors,
    });
    const source = attachRtchatMesh({
      ...clientOptions(src),
      client: {
        ...client,
        on() {
          return;
        },
        off() {
          return;
        },
      },
    });
    const packet = await src.sendAuthored(await src.author("score:42"), "b");
    expect(source.send("unadmitted", [packet], true)).toBe(false);
    expect(source.send("b", [packet], true)).toBe(true);
    await vi.waitFor(() => {
      expect(done).toHaveBeenCalledWith(expect.objectContaining({ status: "accepted" }), "a");
    });
    expect(errors).not.toHaveBeenCalled();
    source.close();
    target.close();
    expect(inbox).toBeUndefined();
  });
});

function clientOptions(mesh: SecureMesh) {
  return {
    mesh,
    authenticatedSeat: () => undefined,
    authenticatedTarget: (seat: string) => (seat === "b" ? "rt-b" : undefined),
    onDecision: vi.fn(),
    onError: vi.fn(),
  };
}
