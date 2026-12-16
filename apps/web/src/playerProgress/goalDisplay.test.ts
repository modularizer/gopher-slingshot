/** Goals stay in catalog order and reveal the items the real game unlocks. */
import { describe, expect, it } from "vitest";
import { achievementFacts } from "./achievements";
import { goalRewards, goalStops } from "./goalDisplay";

describe("goal display", () => {
  it("does not reorder after a later goal is completed", () => {
    const facts = achievementFacts([], { multiplayer: false, voice: false });
    const empty = goalStops(facts, new Set());
    const earned = goalStops(facts, new Set(["both", "passport"]));
    expect(earned.map(({ goal }) => goal.id)).toEqual(empty.map(({ goal }) => goal.id));
    expect(earned.find(({ goal }) => goal.id === "both")?.count).toBe(2);
  });
  it("lists real wardrobe gear and the associated playable characters", () => {
    expect(goalRewards("both")).toMatchObject({
      gear: "Up & Under cuff",
      character: { label: "Frost Scout" },
    });
    expect(goalRewards("passport")).toMatchObject({
      gear: "Passport sash",
      character: { label: "Aurora Sage" },
    });
    expect(goalRewards("quiz")).toEqual({ gear: "Quizmaster pin", character: undefined });
  });
});
