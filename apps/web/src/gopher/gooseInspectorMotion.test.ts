/** The substitute replay has a legible setup, break, reaction and final reveal. */
import {
  advanceGooseOpening,
  gooseOpeningMotion,
  inspectionExitAt,
  inspectionStampAt,
} from "./gooseOpeningMotion";
import { describe, expect, it } from "vitest";
import { springCatchAt, springLaunchAt } from "./gooseCrashAftershock";
import {
  gooseDuration,
  gooseFailSign,
  gooseInspectorMotion,
  gooseSnap,
} from "./gooseInspectorMotion";

describe("Goose Inspector", () => {
  it("arrives before stamping and clears the aiming scene for the player", () => {
    expect(gooseOpeningMotion(0).arrival).toBe(0);
    expect(advanceGooseOpening(0, 5)).toBeLessThan(inspectionStampAt);
    expect(gooseOpeningMotion(1).arrival).toBe(1);
    expect(gooseOpeningMotion(inspectionStampAt - 0.01).stamped).toBe(false);
    expect(gooseOpeningMotion(inspectionStampAt).stamped).toBe(true);
    expect(gooseOpeningMotion(inspectionExitAt)).toMatchObject({
      exit: 1,
      finished: true,
      stamped: true,
    });
  });

  it("stretches the rig until the snap, then leaves time for the failed inspection", () => {
    expect(gooseInspectorMotion(0).pull).toBeGreaterThan(0.5);
    expect(gooseSnap).toBeLessThan(1);
    expect(gooseInspectorMotion(gooseSnap - 0.1).crash).toBeLessThan(0);
    expect(gooseInspectorMotion(gooseSnap + 0.2).crash).toBeGreaterThan(0);
    expect(gooseInspectorMotion(gooseFailSign).stamp).toBe(1);
    expect(gooseDuration - gooseFailSign).toBeGreaterThan(2);
  });

  it("plays the late spring flight and helmet bonk before the verdict", () => {
    const mid = (springLaunchAt + springCatchAt) / 2;
    expect(gooseInspectorMotion(mid).followSpring).toBeGreaterThan(0.9);
    expect(gooseInspectorMotion(springCatchAt + 0.15).bonk).toBeGreaterThan(0.9);
    expect(gooseInspectorMotion(springCatchAt + 0.2).stamp).toBe(0);
    expect(gooseInspectorMotion(gooseFailSign).bonk).toBe(0);
    expect(gooseDuration).toBeGreaterThan(9);
  });
});
