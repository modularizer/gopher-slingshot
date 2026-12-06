/** A rare pillow scene is deterministic and overlays a genuine, single podium takeover. */
import { describe, expect, it } from "vitest";
import { podiumCast, podiumFrame } from "../../gopher/podiumChoreography";
import { pillowMotion, pillowTakeover } from "./podiumPillowFight";
import { podiumPillowAllowed } from "./podiumPillowPolicy";

const king = { id: "king", name: "Jerry", place: 1, score: 60 };
const jack = { id: "jack", name: "Frank", place: 2, score: 40 };
const wild = { id: "wild", name: "Hazel", place: 3, score: 20 };

describe("pillow takeover", () => {
  it("compresses at exactly the first falling actor's original contact beat", () => {
    const cast = podiumCast(
      [king, jack, wild],
      [{ ...jack, place: 1, score: 80 }, { ...king, place: 2 }, wild],
    );
    const beat = pillowTakeover(cast);
    expect(beat?.striker.person.id).toBe(jack.id);
    expect(beat?.holder.person.id).toBe(king.id);
    if (!beat) throw new Error("One actual takeover");
    expect(beat.contact).toBe(beat.holder.start);
    expect(podiumFrame(beat.holder, beat.contact + 0.03).clip).toBe("Tumble");
    expect(pillowMotion(-0.2).wind).toBeGreaterThan(0.5);
    expect(pillowMotion(0).squash).toBeLessThan(0.6);
    expect(pillowMotion(0.6).visible).toBe(false);
  });

  it("does not add a pillow when no incumbent was displaced", () => {
    expect(pillowTakeover(podiumCast([], [king, jack, wild]))).toBeUndefined();
    expect(pillowTakeover(podiumCast([king, jack], [king, jack]))).toBeUndefined();
  });

  it("offers one stable opportunity per regular match, never one per takeover", () => {
    for (let i = 0; i < 100; i++) {
      const key = "MATCH:" + i.toString();
      for (const rounds of [2, 5, 10]) {
        const chosen = Array.from({ length: rounds }, (_, round) =>
          podiumPillowAllowed(key, round, rounds),
        );
        expect(chosen.filter(Boolean).length).toBeLessThanOrEqual(1);
        if (rounds >= 5) expect(chosen.filter(Boolean)).toHaveLength(1);
      }
    }
  });
});
