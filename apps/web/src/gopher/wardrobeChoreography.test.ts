/** All fitting-room tricks end cleanly without moving or changing the actual outfit. */
import { describe, expect, it } from "vitest";
import { wardrobeFrame, wardrobeMoveMs, type WardrobeMove } from "./wardrobeChoreography";

describe("wardrobe choreography", () => {
  it("returns to the stand and retires all effects at the end of any move", () => {
    for (const move of Object.keys(wardrobeMoveMs) as WardrobeMove[]) {
      const result = wardrobeFrame(move, wardrobeMoveMs[move], "head");
      expect(result.done).toBe(true);
      expect(result.y).toBeCloseTo(0);
      expect(Math.cos(result.yaw)).toBeCloseTo(1);
      expect(result.token.visible).toBe(false);
      expect(result.sparkle).toBeCloseTo(0);
    }
  });
  it("sends one pin up and back to the paw before the end", () => {
    const move = (t: number) => wardrobeFrame("toss", wardrobeMoveMs.toss * t, "chest");
    expect(move(0).token.visible).toBe(false);
    expect(move(0.38).token.visible).toBe(true);
    expect(move(0.38).token.y).toBeGreaterThan(1);
    expect(move(0.73).token.visible).toBe(false);
    expect(move(0.73).caught).toBe(true);
  });
});
