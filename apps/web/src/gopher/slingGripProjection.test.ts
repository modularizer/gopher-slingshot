/** The drag handle follows the real rider and primary camera without updating unchanged styles. */
import { Group, Object3D, PerspectiveCamera } from "three";
import { describe, expect, it, vi } from "vitest";
import { createSlingGripProjection } from "./slingGripProjection";

describe("sling grip projection", () => {
  it("tracks move and camera changes, but never draws for replay or Studio", () => {
    const setProperty = vi.fn();
    const canvas = { closest: () => ({ style: { setProperty } }) } as unknown as HTMLCanvasElement;
    const move = createSlingGripProjection(canvas);
    const camera = new PerspectiveCamera(35, 0.5, 0.1, 100);
    camera.position.set(0, 0.32, 5);
    camera.lookAt(0, 0.32, 0);
    camera.updateMatrixWorld();
    const world = new Group();
    const rider = new Object3D();
    world.add(rider);
    move(rider, camera, false, false);
    expect(setProperty.mock.calls).toEqual([
      ["--sling-grip-x", "50.0%"],
      ["--sling-grip-y", "50.0%"],
    ]);
    move(rider, camera, false, false);
    expect(setProperty).toHaveBeenCalledTimes(2);
    world.position.x = 0.25;
    move(rider, camera, false, false);
    expect(setProperty).toHaveBeenCalledTimes(3);
    camera.position.y += 0.3;
    camera.updateMatrixWorld();
    move(rider, camera, true, false);
    move(rider, camera, false, true);
    expect(setProperty).toHaveBeenCalledTimes(3);
    move(rider, camera, false, false);
    expect(setProperty.mock.lastCall?.[0]).toBe("--sling-grip-y");
  });
});
