/** Verify the separate 3D release opener has stable origin and branches by shot mode. */
import { describe, expect, it } from "vitest";
import { airborneBlend, exitPose } from "./launchPresentation";

describe("near-camera release", () => {
  it("starts at the pouch even if a frame precedes detachment", () => {
    expect(exitPose("flight", -1, 45)).toMatchObject({ lift: 0, distance: 0 });
  });
  it("uses the launch inclination without interfering with the geographic flight", () => {
    expect(exitPose("flight", 0.5, 70).lift).toBeGreaterThan(exitPose("flight", 0.5, 15).lift);
    expect(exitPose("flight", 0.5, 15).distance).toBeGreaterThan(0);
  });
  it("shows a fast level exit but sends a steep shot mostly upward", () => {
    const level = exitPose("flight", 0.1, 0);
    const steep = exitPose("flight", 0.1, 84);
    expect(level.distance).toBeGreaterThan(0.7);
    expect(steep.lift).toBeGreaterThan(steep.distance * 2.5);
    expect(exitPose("tunnel", 0.4, -76).lift).toBeLessThan(exitPose("tunnel", 0.4, -20).lift);
  });
  it("keeps the opening below ground for tunnel shots", () => {
    expect(exitPose("tunnel", 0.8, -35).lift).toBeLessThan(exitPose("tunnel", 0.2, -35).lift);
    expect(exitPose("tunnel", 0.5, -35).distance).toBeGreaterThan(0);
    expect(exitPose("tunnel", 0.04, -35).lift).toBeGreaterThan(0.1);
    expect(exitPose("tunnel", 0.85, -35).lift).toBeLessThan(-1);
  });

  it("separates before introducing airtime pose or pitching", () => {
    expect(airborneBlend(0)).toBe(0);
    expect(airborneBlend(0.05)).toBe(0);
    expect(airborneBlend(0.1)).toBeGreaterThan(0);
    expect(airborneBlend(0.11)).toBeLessThan(1);
    expect(airborneBlend(0.21)).toBe(1);
  });
});
