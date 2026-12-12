/** A globe close-up follows the marker, fogs only at the nose, and clears before returning. */
import { describe, expect, it } from "vitest";
import { globeLandingBeat, landingFlybySeconds } from "./globeLandingTiming";

describe("find my gopher camera beats", () => {
  it("approaches before the gag and ends with a clean landing view", () => {
    expect(globeLandingBeat(0)).toMatchObject({ orbit: 0, local: 0, mist: 0, retreat: 0 });
    expect(globeLandingBeat(2.98)).toMatchObject({
      orbit: 1,
      local: 1,
      peek: 1,
      wipe: 0,
      retreat: 0,
    });
    expect(globeLandingBeat(4.32).wipe).toBeGreaterThan(0.25);
    expect(globeLandingBeat(4.32).paw).toBe(1);
    expect(globeLandingBeat(landingFlybySeconds)).toMatchObject({
      mist: 0,
      wipe: 1,
      paw: 0,
      retreat: 1,
    });
  });
});
