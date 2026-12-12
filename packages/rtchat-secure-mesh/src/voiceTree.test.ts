/** Voice forwarding stays on existing links and never exceeds aggregate configured fanout. */
import { describe, expect, it } from "vitest";
import { fourWayNeighbors } from "./layout";
import { voiceTree } from "./voiceTree";
import { voiceControl, voiceFields, voiceGrants } from "./voiceWire";

describe("bounded RTChat voice topology", () => {
  it.each([1, 2, 4, 10, 20, 100, 200, 512, 1024])("connects every seat at size %i", (size) => {
    const tree = voiceTree(size);
    expect(tree.reduce((sum, next) => sum + next.length, 0)).toBe(2 * (size - 1));
    const seen = new Set([0]);
    for (const i of seen) {
      const neighbors = tree[i] ?? [];
      expect(neighbors.length).toBeLessThanOrEqual(3);
      const existing = fourWayNeighbors(size, i).connections;
      for (const j of neighbors) {
        expect(existing).toContain(j);
        expect(tree[j]).toContain(i);
        seen.add(j);
      }
    }
    expect(seen.size).toBe(size);
    expect(voiceTree(size)).toEqual(tree);
  });

  it("uses a different configuration without using excluded edges or silently exceeding a cap", () => {
    const tree = voiceTree(20, 4, (a, b) => a !== 0 || b !== 1);
    expect(tree[0]).not.toContain(1);
    expect(Math.max(...tree.map((next) => next.length))).toBeLessThanOrEqual(4);
    expect(() => voiceTree(20, 1)).toThrow("No connected voice tree");
    expect(() => voiceTree(20, 3, () => false)).toThrow("No connected voice tree");
  });
});

describe("voice frame and floor parsing", () => {
  const sig = "A".repeat(86);
  it("rejects oversized or malformed controls", () => {
    expect(voiceControl(JSON.stringify(["i", 0, 5, true, sig]))?.[0]).toBe("i");
    expect(voiceControl(JSON.stringify(["i", 0, 5, true, sig.slice(1)]))).toBeUndefined();
    expect(voiceControl(" ".repeat(2049))).toBeUndefined();
  });
  it("rejects too many grants even if all seats exist, and invalid grant combinations", () => {
    expect(
      voiceGrants(
        [
          [0, 1],
          [5, 2],
        ],
        6,
        2,
      ),
    ).toEqual(
      new Map([
        [0, 1],
        [5, 2],
      ]),
    );
    expect(
      voiceGrants(
        [
          [0, 1],
          [5, 2],
          [1, 3],
        ],
        6,
        2,
      ),
    ).toBeUndefined();
    expect(
      voiceGrants(
        [
          [0, 1],
          [0, 2],
        ],
        6,
        2,
      ),
    ).toBeUndefined();
    expect(voiceGrants([[6, 1]], 6, 2)).toBeUndefined();
  });
  it("rejects absent media, zero sequence, and over-limit Opus payloads", () => {
    expect(voiceFields(new ArrayBuffer(78))).toBeUndefined();
    const packet = new ArrayBuffer(79);
    expect(voiceFields(packet)).toBeUndefined();
    new DataView(packet).setUint32(6, 1);
    expect(voiceFields(packet)?.seq).toBe(1);
    expect(voiceFields(new ArrayBuffer(591))).toBeUndefined();
  });
});
