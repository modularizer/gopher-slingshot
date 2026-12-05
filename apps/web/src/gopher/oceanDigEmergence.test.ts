/** Ocean-bound dig replays retain the underground path and finish facing the rescue camera. */
import { Group, PerspectiveCamera, Scene, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createTunnelRoute } from "./cinematicTunnelPath";
import type { GopherModel } from "./gopherModel";
import {
  createOceanDigEmergence,
  oceanDigBreachSeconds,
  oceanDigRoute,
  oceanDigSurfaceSeconds,
} from "./oceanDigEmergence";
import { districtName } from "./replayArrivalPhoto";

const tunnel = () => createTunnelRoute(new Vector3(0.12, 0.98, -2.22), new Vector3(0, -4, -6));

describe("ocean dig emergence", () => {
  it("keeps the rocky breach continuous in position and velocity", () => {
    const ground = tunnel();
    const route = oceanDigRoute(ground);
    const p = new Vector3();
    const v = new Vector3();
    const expected = ground.sample(oceanDigBreachSeconds, new Vector3(), v);
    expect(route.sample(oceanDigBreachSeconds, p).distanceTo(expected)).toBeLessThan(1e-9);
    const nextTangent = new Vector3();
    expect(
      route.sample(oceanDigBreachSeconds + 1e-6, p, nextTangent).distanceTo(expected),
    ).toBeLessThan(1e-5);
    expect(nextTangent.distanceTo(v)).toBeLessThan(1e-4);
  });

  it("swims upward and settles at the surface position used by the ocean rescue", () => {
    const ground = tunnel();
    const route = oceanDigRoute(ground);
    const p = new Vector3();
    expect(route.sample(oceanDigBreachSeconds + 0.8, p).y).toBeGreaterThan(ground.surface + 0.9);
    expect(p.y).toBeLessThan(route.waterline - 1);
    const v = new Vector3();
    route.sample(oceanDigSurfaceSeconds, p, v);
    expect(p.y).toBeCloseTo(route.waterline - 0.29);
    expect(p.x).toBeCloseTo(route.touchdown.x);
    expect(p.z).toBeCloseTo(route.touchdown.z);
    expect(route.touchdown.y).toBeCloseTo(route.waterline + 0.19);
    expect(v.length()).toBeCloseTo(0);
    expect(route.sample(99, new Vector3()).distanceTo(p)).toBeCloseTo(0);
  });

  it("reuses the same surface pose and scenery partition after scrubbing", () => {
    const calls: string[] = [];
    const root = new Group();
    const gopher: GopherModel = {
      root,
      pose(clip) {
        calls.push(clip);
      },
      aimHeadAlong() {},
      expressSulk() {},
      seatLift: () => 0,
      dispose() {},
    };
    const camera = new PerspectiveCamera(42, 1, 0.01, 120);
    const scene = new Scene();
    const shot = createOceanDigEmergence(tunnel(), gopher);
    scene.add(shot.root);
    expect(shot.root.getObjectByName(districtName)).toBeDefined();
    shot.update(oceanDigSurfaceSeconds, camera);
    const expected = root.position.clone();
    const orientation = root.quaternion.clone();
    const eye = camera.position.clone();
    const forward = new Vector3(0, 0, 1).applyQuaternion(orientation);
    expect(forward.z).toBeGreaterThan(0.95);
    shot.update(7.23, camera);
    shot.update(1.25, camera);
    expect(shot.root.visible).toBe(false);
    shot.update(oceanDigSurfaceSeconds, camera);
    expect(shot.root.visible).toBe(true);
    expect(root.position.distanceTo(expected)).toBeCloseTo(0);
    expect(root.quaternion.angleTo(orientation)).toBeCloseTo(0);
    expect(camera.position.distanceTo(eye)).toBeCloseTo(0);
    expect(calls).toEqual(["Wave", "DigUnderground", "Wave"]);
    shot.dispose();
    expect(shot.root.parent).toBeNull();
  });
});
