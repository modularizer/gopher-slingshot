/** Keep the mint tin's practical beats within the extra runtime. */
import { describe, expect, it } from "vitest";
import { cinematicTunnelSeconds, tunnelLandSeconds } from "../../gopher/cinematicTunnelPath";
import {
  DIG_CAMEO_EXTRA_SECONDS,
  mintContactSeconds,
  mintEase,
  mintEndSeconds,
  mintEntrySeconds,
  mintFlickSeconds,
  mintSettlesSeconds,
} from "./mintTiming";

describe("mint cameo timing", () => {
  it("starts with the same exit and gives the gag a beat before the rescue", () => {
    expect(mintEntrySeconds).toBeLessThan(0);
    expect(mintSettlesSeconds).toBeLessThan(mintFlickSeconds);
    expect(mintFlickSeconds).toBeLessThan(mintContactSeconds);
    expect(tunnelLandSeconds + mintEndSeconds).toBeCloseTo(
      cinematicTunnelSeconds + DIG_CAMEO_EXTRA_SECONDS,
    );
  });

  it("is scrub-safe before, during, and after each beat", () => {
    expect(mintEase(1, 3, -1)).toBe(0);
    expect(mintEase(1, 3, 2)).toBe(0.5);
    expect(mintEase(1, 3, 10)).toBe(1);
  });
});
