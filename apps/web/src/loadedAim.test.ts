/** Loaded digs stay fixed while the player looks around or changes their pull. */
import { describe, expect, it } from "vitest";
import { aimAfterPull, aimAfterTilt, aimForRound } from "./loadedAim";
import { readOrientation } from "./controls";

describe("loaded phone aim", () => {
  it("keeps the launch heading and elevation while the phone moves or the user adjusts range", () => {
    const loaded = aimAfterPull(undefined, 2, { heading: 33, elevation: 21 }, 40);
    expect(loaded).toEqual({ round: 2, heading: 33, elevation: 21 });
    expect(aimAfterPull(loaded, 2, { heading: 240, elevation: -11 }, 65)).toBe(loaded);
  });

  it("exposes live aim after a full unload, and never leaks a shot into the next round", () => {
    const loaded = aimAfterPull(undefined, 2, { heading: 33, elevation: 21 }, 40);
    const moved = { heading: 240, elevation: 33 };
    const unloaded = aimAfterPull(loaded, 2, moved, 0);
    expect(unloaded).toBeUndefined();
    expect(aimForRound(loaded, 3)).toBeUndefined();
    expect(aimAfterPull(unloaded, 2, moved, 60)).toEqual({
      ...moved,
      round: 2,
    });
  });
  it("switches from a loaded launch to dig when the physical top points down", () => {
    const loaded = aimAfterPull(undefined, 0, { heading: 33, elevation: 28 }, 40);
    const sensor = {
      alpha: 270,
      beta: -65,
      gamma: 0,
    } as DeviceOrientationEvent;
    const tilt = readOrientation(sensor)?.elevation;
    expect(tilt).toBeCloseTo(-65);
    expect(aimAfterTilt(loaded, 0, tilt ?? NaN)).toBeUndefined();
  });

  it("holds a loaded dig across the horizon until the player unloads", () => {
    const dig = aimAfterPull(undefined, 1, { heading: 33, elevation: -42 }, 18);
    expect(aimAfterTilt(dig, 1, -70)).toBe(dig);
    expect(aimAfterTilt(dig, 1, 3)).toBe(dig);
    expect(aimAfterTilt(dig, 2, 25)).toBe(dig);
    expect(aimAfterTilt(dig, 1, 25)).toBe(dig);
    expect(aimAfterTilt(dig, 1, 89)).toBe(dig);
    expect(aimAfterPull(dig, 1, { heading: 280, elevation: 25 }, 18)).toBe(dig);
    expect(aimAfterPull(dig, 1, { heading: 280, elevation: 25 }, 0)).toBeUndefined();
  });
});
