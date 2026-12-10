/** The broom chase is a disposable visual-only act with deterministic cuts. */
import { describe, expect, it, vi } from "vitest";
import { Group, Mesh, PerspectiveCamera, Scene, Vector3, type Object3D } from "three";
import type { GopherModel } from "../../../gopher/gopherModel";
import { createBroomChase } from "./broomChase";

function named(root: Object3D, name: string): Object3D {
  const value = root.getObjectByName(name);
  if (!value) throw new Error("Missing stage object: " + name);
  return value;
}

function setup() {
  const root = new Group();
  const pose = vi.fn();
  const disposeRider = vi.fn();
  const rider: GopherModel = {
    root,
    pose,
    aimHeadAlong: vi.fn(),
    expressSulk: vi.fn(),
    seatLift: vi.fn(() => 0),
    dispose: disposeRider,
  };
  const scene = new Scene();
  scene.add(root);
  const anchor = new Vector3(2, 10, -7);
  const act = createBroomChase(rider, scene, anchor);
  const scenery = named(scene, "Broom chase");
  const broom = named(scenery, "Broomstick with lashed straw");
  const ball = named(scenery, "Golden Snitch");
  const scarf = named(scenery, "Crimson and gold flying scarf");
  const camera = new PerspectiveCamera(37, 390 / 760);
  return { act, anchor, ball, broom, camera, rider, scene, scenery, scarf, pose, disposeRider };
}

describe("Mid-flight broom chase", () => {
  it("moves the rider and Snitch, tracks the catch, and can scrub deterministically", () => {
    const { act, anchor, ball, broom, camera, rider, scenery, scarf, pose } = setup();
    expect(scenery.visible).toBe(false);
    act.update(2.9, camera, 1);
    expect(pose).toHaveBeenCalled();
    expect(scenery.visible).toBe(true);
    expect(broom.children.length).toBeGreaterThan(12);
    expect(scarf.children.length).toBeGreaterThan(8);
    const first = ball.position.clone();
    const view = camera.position.clone();
    act.update(5.7, camera, 1);
    expect(ball.position.distanceTo(rider.root.position)).toBeLessThan(0.8);
    expect(ball.position.distanceTo(first)).toBeGreaterThan(0.3);
    act.update(2.9, camera, 1);
    expect(ball.position.toArray()).toEqual(first.toArray());
    expect(camera.position.toArray()).toEqual(view.toArray());
    expect(anchor.toArray()).toEqual([2, 10, -7]);
  });

  it("hides and releases its own props without removing the shared rider", () => {
    const { act, rider, scene, scenery, broom, disposeRider } = setup();
    const mesh = broom.children.find((child): child is Mesh => child instanceof Mesh);
    if (!mesh) throw new Error("The broom is missing its handle");
    const dispose = vi.spyOn(mesh.geometry, "dispose");
    act.hide();
    expect(scenery.visible).toBe(false);
    act.dispose();
    expect(dispose).toHaveBeenCalledOnce();
    expect(scene.children).toEqual([rider.root]);
    expect(disposeRider).not.toHaveBeenCalled();
  });
});
