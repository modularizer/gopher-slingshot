/** The overview depicts the same sampled path, preserving altitude and impact. */
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { cinematicContactSeconds, createCinematicRoute } from "../gopher/cinematicFlight";
import { createFlightOverviewLayout } from "./flightOverviewRoute";

describe("flight overview", () => {
  it("uses the unaltered close-up points ahead of the authored launch-to-impact arc", () => {
    const handoff = new Vector3(0.18, 5.2, -11);
    const route = createCinematicRoute(handoff, {
      launcher: "planet",
      power: 1,
      elevation: 70,
      impact: "building",
    });
    const extras = [new Vector3(0, 1, -0.2), new Vector3(0.13, 2.8, -5.45), handoff];
    const layout = createFlightOverviewLayout({ ...route, launchArc: extras });
    expect(layout.launchArc).toHaveLength(extras.length);
    expect(layout.start.equals(layout.transform(extras[0] ?? handoff))).toBe(true);
    expect(layout.launchArc.at(-1)?.equals(layout.path.getPoint(0))).toBe(true);
    expect(layout.impact.equals(layout.transform(route.touchdown))).toBe(true);
    expect(layout.impact.y).toBeCloseTo(route.touchdown.y * layout.scale, 9);
  });

  it("samples the exact route and preserves world-space proportions even without a close-up", () => {
    const start = new Vector3(0.18, 5.2, -11);
    const route = createCinematicRoute(start, {
      launcher: "grass",
      power: 0.4,
      elevation: 20,
      impact: "ground",
    });
    const layout = createFlightOverviewLayout(route);
    expect(layout.launchArc).toEqual([]);
    // The elevated handoff is already at bird height, even with this small launcher.
    expect(layout.markers.map((marker) => marker.id)).toEqual([
      "launch",
      "birds",
      "apex",
      "impact",
    ]);
    for (const seconds of [0, 2.12, 6.4, 9.2, cinematicContactSeconds]) {
      const raw = new Vector3();
      route.sample(seconds, raw, new Vector3());
      const mapped = layout.path.getPoint(seconds / cinematicContactSeconds);
      expect(layout.transform(raw).distanceTo(mapped)).toBeLessThan(1e-8);
      expect(raw.distanceTo(start) * layout.scale).toBeCloseTo(mapped.distanceTo(layout.start), 8);
    }
  });
});
