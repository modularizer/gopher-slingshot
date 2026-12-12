/** Check the sparse room's degree and redundancy, apart from browser and network limits. */
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isScoreMeshRoom, meshDegree, meshNeighbors } from "./scoreMeshTopology";
import { decodeMeshSignal } from "./scoreMeshWire";

function room(size: number): string[] {
  return Array.from({ length: size }, (_, i) =>
    createHash("sha256").update(String(i)).digest("hex").slice(0, 12),
  );
}

function reachable(graph: ReadonlyMap<string, Set<string>>, from: string, lost?: string) {
  const seen = new Set([from]);
  const queue = [from];
  for (const id of queue)
    for (const peer of graph.get(id) ?? [])
      if (peer !== lost && !seen.has(peer)) {
        seen.add(peer);
        queue.push(peer);
      }
  return seen;
}

describe("Gopher's bounded score mesh", () => {
  it.each([10, 100, 1_000])(
    "builds symmetric paths with at most six links at %i devices",
    (size) => {
      const ids = room(size);
      const graph = new Map(ids.map((id) => [id, meshNeighbors(id, ids)]));
      const edges = [...graph].flatMap(([from, peers]) => {
        expect(peers.size).toBeLessThanOrEqual(meshDegree);
        expect(peers.has(from)).toBe(false);
        return [...peers].map((to) => graph.get(to)?.has(from));
      });
      expect(edges.every(Boolean)).toBe(true);
      expect(reachable(graph, ids[1] ?? "", ids[0]).size).toBe(size - 1);
      const remaining = ids.filter((_, i) => i % 4 !== 0);
      const repaired = new Map(remaining.map((id) => [id, meshNeighbors(id, remaining)]));
      expect(reachable(repaired, remaining[0] ?? "").size).toBe(remaining.length);
    },
  );

  it("isolates the experimental room and rejects gameplay packets on the broker", () => {
    const packet = (value: object) => new TextEncoder().encode(JSON.stringify(value));
    const from = room(1)[0];
    expect(isScoreMeshRoom("MESH-TEST")).toBe(true);
    expect(isScoreMeshRoom("PUBLIC-2-10")).toBe(false);
    expect(decodeMeshSignal(packet({ kind: "here", from }))).toEqual({ kind: "here", from });
    expect(decodeMeshSignal(packet({ kind: "events", from, events: [] }))).toBeUndefined();
    expect(
      decodeMeshSignal(packet({ kind: "ice", from, attempt: from, candidate: { candidate: "x" } })),
    ).toBeUndefined();
  });
});
