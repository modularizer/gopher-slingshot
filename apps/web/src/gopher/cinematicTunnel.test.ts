/** Verify continuous path handoff and the distinct entry, digging, and emergence beats. */
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import {
  cinematicTunnelSeconds,
  createTunnelRoute,
  tunnelChapter,
  tunnelLandSeconds,
} from "./cinematicTunnelPath";

describe("illustrative dugout replay", () => {
  it("begins exactly at detachment's sampled position and velocity", () => {
    const start = new Vector3(0.02, 1.12, -2.91);
    const incoming = new Vector3(0, -5.42, -6.37);
    const route = createTunnelRoute(start, incoming);
    const velocity = new Vector3();
    const initial = route.sample(0, new Vector3(), velocity);
    expect(initial.toArray()).toEqual(start.toArray());
    expect(velocity.toArray()).toEqual(incoming.toArray());
  });

  it("goes underground, digs steadily, bursts upward, then settles at the grassy surface", () => {
    const route = createTunnelRoute(new Vector3(0, 0.64, -1.4), new Vector3(0, -4, -5));
    const point = new Vector3();
    expect(route.sample(1.4, point).y).toBeLessThan(route.surface - 2);
    expect(route.sample(4.4, point).y).toBeLessThan(route.surface - 2);
    expect(route.sample(6.61, point).y).toBeGreaterThan(route.surface + 1.3);
    expect(route.sample(cinematicTunnelSeconds, point).y).toBeCloseTo(route.surface + 0.055);
    expect(route.sample(tunnelLandSeconds, point).toArray()).toEqual(route.end.toArray());
    expect(route.entry.y).toBe(route.surface);
    expect(route.exit.y).toBe(route.surface);
    expect(route.exit.z).toBeLessThan(route.entry.z - 17);
    expect([0.3, 2.5, 5.4, 6.51, 8].map(tunnelChapter)).toEqual([
      "Into the ground",
      "Digging",
      "Digging back up",
      "Pop out",
      "Back on the grass",
    ]);
  });

  it("does not reverse course at authored joins and keeps the velocity continuous", () => {
    const route = createTunnelRoute(new Vector3(0, 1.2, -2.5), new Vector3(0, -6, -7));
    const point = new Vector3();
    let previousZ = Number.POSITIVE_INFINITY;
    for (let t = 0; t <= 8.2; t += 0.02) {
      const z = route.sample(t, point).z;
      expect(z).toBeLessThanOrEqual(previousZ + 1e-8);
      previousZ = z;
    }
    const before = new Vector3();
    const after = new Vector3();
    for (const knot of [0.46, 0.88, 1.45, 3.19, 5.62, 6.62]) {
      route.sample(knot - 1e-5, point, before);
      route.sample(knot + 1e-5, point, after);
      expect(before.distanceTo(after)).toBeLessThan(0.003);
    }
  });
});
