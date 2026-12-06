/** A loaded phone aim stays fixed across movement, pull adjustments and launcher changes. */
import { describe, expect, it } from "vitest";
import { aimAfterPull, aimForRound } from "./loadedAim";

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
    expect(aimAfterPull(unloaded, 2, moved, 60)).toEqual({ ...moved, round: 2 });
  });
});
