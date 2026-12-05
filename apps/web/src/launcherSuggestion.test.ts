/** Slingshot suggestions, range filtering and auto-selection, keeping the selected distance. */
import { describe, expect, it } from "vitest";
import { launchers } from "./locations";
import {
  bestLauncherFor,
  launchersForTarget,
  pullAfterLauncherSwitch,
  nextLauncher,
  transferredPull,
} from "./launcherSuggestion";

describe("launcher nudges", () => {
  it("uses neighboring tiers, with no recommendation beyond the ends", () => {
    expect(nextLauncher("toothpick", -1)?.id).toBe("grass");
    expect(nextLauncher("toothpick", 1)?.id).toBe("sapling");
    expect(nextLauncher("grass", -1)).toBeUndefined();
    expect(nextLauncher("planet", 1)).toBeUndefined();
  });
  it("keeps exact distance across a fractional tier swap and back", () => {
    const power = pullAfterLauncherSwitch("grass", "toothpick", 100);
    expect(power).toBeCloseTo((365.76 / 1609.344) * 100, 12);
    expect(pullAfterLauncherSwitch("toothpick", "grass", power)).toBeCloseTo(100, 12);
    expect(pullAfterLauncherSwitch("toothpick", "toothpick", 33.351)).toBeCloseTo(33.351, 12);
  });

  it("preserves miles when switching tiers and clamps unreachable values", () => {
    expect(transferredPull(1000, 100, 5000)).toBe(20);
    expect(transferredPull(5000, 19, 1000)).toBe(95);
    expect(transferredPull(5000, 50, 1000)).toBe(100);
  });
});

describe("launchers for a target distance", () => {
  it("hides tiers under 10% or over 20x the target, but keeps the current one", () => {
    const ids = (meters: number, current: string) =>
      launchersForTarget(meters, current).map(({ id }) => id);
    const mile = 1609.344;
    const list = ids(100 * mile, "toothpick");
    expect(list).toContain("toothpick");
    expect(list).not.toContain("grass");
    expect(list).not.toContain("planet");
    expect(ids(100 * mile, "sapling")).not.toContain("toothpick");
    expect(launchersForTarget(undefined, "grass").length).toBeGreaterThan(list.length);
  });
  it("steps only between visible tiers", () => {
    const mile = 1609.344;
    expect(nextLauncher("sapling", -1, 100 * mile)?.id).not.toBe("toothpick");
  });
});

describe("automatic slingshot", () => {
  it("picks the biggest tier not over 20x the target distance", () => {
    const mile = 1609.344;
    const pick = bestLauncherFor(100 * mile);
    expect(pick.range).toBeLessThanOrEqual(2000 * mile);
    const bigger = launchers.find(({ range }) => range > pick.range);
    if (bigger) expect(bigger.range).toBeGreaterThan(2000 * mile);
    expect(bestLauncherFor(1).id).toBe("grass");
  });
});
