/** Direct-first voice paths use only existing mesh edges and leave relay budgets unchanged. */
import { describe, expect, it } from "vitest";
import { fourWayNeighbors } from "./layout";
import { chooseVoiceRoutes, voiceTargets, type VoiceRouting } from "./voiceRoutes";

const slots = (size: number) => Array.from({ length: size }, (_, i) => i);
const defaults = { maxRelay: 3, maxDirect: 8, directCallMax: 9 };

function checkPaths(
  roomSize: number,
  participants: readonly number[],
  routing: VoiceRouting,
  relay: number,
  own: number,
  eligible?: (a: number, b: number) => boolean,
): void {
  for (const source of participants.keys()) {
    const arrived = new Map([[source, -1]]);
    for (const [self, from] of arrived) {
      const targets = voiceTargets(routing, source, self, from);
      expect(targets.length).toBeLessThanOrEqual(self === source ? own : relay - 1);
      const roomSlot = participants[self] ?? -1;
      const mesh = fourWayNeighbors(roomSize, roomSlot);
      for (const next of targets) {
        expect(arrived.has(next)).toBe(false);
        const other = participants[next] ?? -1;
        expect(mesh.connections).toContain(other);
        expect(eligible?.(Math.min(roomSlot, other), Math.max(roomSlot, other)) ?? true).toBe(true);
        arrived.set(next, self);
      }
    }
    expect(arrived.size).toBe(participants.length);
  }
}

describe("voice routing policy", () => {
  it("uses all existing direct links in a five-person call", () => {
    const room = slots(5);
    const routing = chooseVoiceRoutes(5, room, defaults);
    checkPaths(5, room, routing, 3, 8);
    for (const source of room)
      expect(voiceTargets(routing, source, source, -1).sort((a, b) => a - b)).toEqual(
        [...fourWayNeighbors(5, source).connections].sort((a, b) => a - b),
      );
  });
  it("relays only the gaps in a small call with a missing authenticated link", () => {
    const room = slots(5);
    const eligible = (a: number, b: number) => a !== 0 || b !== 1;
    const routing = chooseVoiceRoutes(5, room, { ...defaults, eligible });
    checkPaths(5, room, routing, 3, 8, eligible);
    expect(voiceTargets(routing, 0, 0, -1).sort((a, b) => a - b)).toEqual([2, 3]);
    expect(routing.parents[0]?.[1]).not.toBe(0);
    expect(voiceTargets(routing, 0, 1, 0)).toEqual([]);
  });
  it("uses the bounded shared tree above the cutoff, and accepts a raised cutoff", () => {
    const room = slots(10);
    const normal = chooseVoiceRoutes(10, room, defaults);
    expect(normal.parents).toHaveLength(0);
    const direct = chooseVoiceRoutes(10, room, { ...defaults, directCallMax: 10, maxDirect: 4 });
    expect(direct.parents).toHaveLength(10);
    checkPaths(10, room, normal, 3, 3);
    checkPaths(10, room, direct, 3, 4);
    expect(voiceTargets(direct, 0, 0, -1)).toHaveLength(4);
  });
  it("counts only joined voice participants without inventing links to other seats", () => {
    const room = [0, 1, 4, 5, 6];
    const routing = chooseVoiceRoutes(20, room, defaults);
    expect(routing.parents).toHaveLength(5);
    checkPaths(20, room, routing, 3, 8);
    expect(() => chooseVoiceRoutes(20, [0, 11], defaults)).toThrow("No connected voice tree");
  });
});
