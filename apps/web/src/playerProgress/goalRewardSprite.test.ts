/** Prevent the goal catalog from drifting away from the lightweight reward artwork. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { achievementCatalog } from "./achievements";
import layout from "./goalRewardLayout.json";
import { goalRewardSprite } from "./goalRewardSprite";

describe("goal reward sprites", () => {
  it("has a distinct tile for every goal", () => {
    expect([...layout.ids].sort()).toEqual(achievementCatalog.map(({ id }) => id).sort());
    const positions = achievementCatalog.map(({ id }) => goalRewardSprite(id)?.backgroundPosition);
    expect(positions).not.toContain(undefined);
    expect(new Set(positions).size).toBe(positions.length);
  });

  it("bundles the entire atlas under an 80 KiB budget", () => {
    const image = readFileSync(new URL("../../public/rewards/goal-gear.webp", import.meta.url));
    expect(image.toString("ascii", 8, 12)).toBe("WEBP");
    expect(image.length).toBeLessThan(80 * 1024);
  });
});
