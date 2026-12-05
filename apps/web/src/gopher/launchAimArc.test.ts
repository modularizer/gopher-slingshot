/** Long flights show only the true, almost straight opening metres. */
import { describe, expect, it } from "vitest";
import { buildAimTrajectory, previewMeters } from "../aimTrajectory";
import { planFlight } from "../flightRangePlanner";
import { launchers, places } from "../locations";

describe("solved and uncompressed aim guide", () => {
  it("matches the real takeoff angle for the reported 1,092 mile shot", () => {
    const launcher = launchers.find(({ id }) => id === "continent");
    const origin = places.find(({ id }) => id === "nyc");
    if (!launcher || !origin) throw new Error("Missing game fixtures");
    const search = {
      origin: origin.point,
      launcher,
      heading: 0,
      meters: 1092 * 1609.344,
    };
    const { plan } = planFlight(search);
    if (!plan) throw new Error("The 1,092 mile flight should be reachable");
    const guide = buildAimTrajectory(search, plan);
    const first = guide.points[1];
    const last = guide.points.at(-1);
    if (!first || !last) throw new Error("Missing trajectory samples");
    expect(Math.hypot(...last)).toBeCloseTo(previewMeters, 1);
    expect(last[1]).toBeGreaterThan(5);
    expect(last[2]).toBeLessThan(-5);
    expect((Math.atan2(first[1], -first[2]) * 180) / Math.PI).toBeCloseTo(plan.elevation, 1);
    expect((Math.atan2(last[1], -last[2]) * 180) / Math.PI).toBeCloseTo(plan.elevation, 1);
    expect(guide.elevation).toBe(plan.elevation);
  });
});
