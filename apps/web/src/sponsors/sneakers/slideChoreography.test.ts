/** Protect the visible stop, alternating feet, and repeatable replay camera cues. */
import { describe, expect, it } from "vitest";
import {
  slideBegins,
  slideEnds,
  sneakerPose,
  sneakerSeconds,
  sneakerStep,
} from "./slideChoreography";

describe("Moon Loam moonwalk", () => {
  it("glides across the real deck rim, then settles on the showroom floor", () => {
    const hold = sneakerPose(slideBegins);
    const mid = sneakerPose(4.5);
    const lip = sneakerPose(slideEnds);
    const end = sneakerPose(sneakerSeconds);
    expect(hold.x).toBe(0);
    expect(mid.x).toBeGreaterThan(0.5);
    expect(mid.yaw).toBeLessThan(-0.9);
    expect(Math.hypot(lip.x, lip.z)).toBeGreaterThan(4.2);
    expect(end.y).toBeCloseTo(-0.294);
    expect(end.ashamed).toBe(1);
  });

  it("alternates the heel lift and returns to planted feet", () => {
    const diff = (time: number) => sneakerStep(time, 1).y - sneakerStep(time, -1).y;
    expect(diff(3.25)).toBeGreaterThan(0.02);
    expect(diff(3.55)).toBeLessThan(-0.02);
    expect(diff(8.25)).toBeCloseTo(0, 8);
  });

  it("can be scrubbed backward without history changing a pose", () => {
    const prior = sneakerPose(4.6);
    void sneakerPose(8);
    expect(sneakerPose(4.6)).toEqual(prior);
  });
});
