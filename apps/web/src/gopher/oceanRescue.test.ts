/** Verify the rescue choreography never moves the rider before the splash. */
import { describe, expect, it } from "vitest";
import { Group, PerspectiveCamera, Scene, Vector3 } from "three";
import {
  createOceanRescue,
  oceanRescueSeconds,
  rescueTiming,
  scoredOceanRescue,
} from "./oceanRescue";
import type { GopherModel } from "./gopherModel";

describe("ocean rescue", () => {
  it("only extends scored ocean films", () => {
    expect(scoredOceanRescue(true, "ocean")).toBe(true);
    expect(scoredOceanRescue(false, "ocean")).toBe(false);
    expect(scoredOceanRescue(true, "forest")).toBe(false);
    expect(scoredOceanRescue(true, undefined)).toBe(false);
  });

  it("reaches the swimmer before hoisting them clear of the waves", () => {
    const contact = new Vector3(3, 0.19, -30);
    const scene = new Scene();
    const rescue = createOceanRescue(scene, contact);
    const noop = () => undefined;
    const gopher: GopherModel = {
      root: new Group(),
      pose: noop,
      aimHeadAlong: noop,
      expressSulk: noop,
      seatLift: () => 0,
      dispose: noop,
    };
    const camera = new PerspectiveCamera();
    gopher.root.position.copy(contact);
    rescue.update(-1, gopher, camera);
    expect(scene.children[0]?.visible).toBe(false);
    expect(gopher.root.position.equals(contact)).toBe(true);
    expect(rescueTiming(2.76).lower).toBe(1);
    expect(rescueTiming(2.76).hoist).toBe(0);
    expect(rescueTiming(oceanRescueSeconds + 1.45).clear).toBe(1);
    rescue.update(3.05, gopher, camera);
    expect(scene.children[0]?.visible).toBe(true);
    expect(gopher.root.position.y).toBeLessThan(0.4);
    gopher.root.position.copy(contact);
    rescue.update(5.05, gopher, camera);
    expect(gopher.root.position.y).toBeGreaterThan(1.8);

    expect(camera.position.z).toBeGreaterThan(contact.z);
    expect(camera.fov).toBe(46);
  });
});
