/** A celebration sits between impact and rescue without skipping the physical replay. */
import { describe, expect, it } from "vitest";
import { paradeFrame, paradeLandingSeconds, paradeScratchAt } from "./bullseyeLandingTiming";

describe("landing parade clock", () => {
  it("never alters the approach, holds at landing, then continues without a jump", () => {
    const at = 12.5;
    expect(paradeFrame(at - 1, at, paradeLandingSeconds)).toEqual({
      age: -1,
      replaySeconds: at - 1,
      playing: false,
    });
    const scratch = paradeFrame(at + paradeScratchAt, at, paradeLandingSeconds);
    expect(scratch.age).toBeCloseTo(paradeScratchAt);
    expect(scratch.replaySeconds).toBeCloseTo(at);
    expect(scratch.playing).toBe(true);
    const resumed = paradeFrame(at + paradeLandingSeconds + 0.25, at, paradeLandingSeconds);
    expect(resumed.replaySeconds).toBeCloseTo(at + 0.25);
    expect(resumed.playing).toBe(false);
  });
  it("does not delay a landing when the assets are unavailable", () => {
    expect(paradeFrame(19, 10, 0)).toEqual({ age: 9, replaySeconds: 19, playing: false });
  });
});
