/** Landing extras leave shot/rig ownership with the normal replay. */
import { Group, PerspectiveCamera, Scene, Vector3 } from "three";
import { expect, it, vi } from "vitest";
import type { GopherModel } from "../../gopher/gopherModel";
import { borrowLandingActor } from "./borrowLandingActor";
import { blackberryBeat } from "./landing-blackberry/blackberryRescue";
import { createUfoRescue, ufoRescueBeat } from "./landing-ufo/ufoRescue";

function rig() {
  const actor = {
    root: new Group(),
    pose: vi.fn(),
    aimHeadAlong: vi.fn(),
    expressSulk: vi.fn(),
    seatLift: vi.fn(() => 0),
    dispose: vi.fn(),
  } satisfies GopherModel;
  return actor;
}

it("does not touch the borrowed actor until playback and restores its original pose hierarchy", () => {
  const actor = rig();
  const source = new Group();
  const other = new Scene();
  const jaw = new Group();
  actor.root.add(jaw);
  source.add(actor.root);
  actor.root.position.set(1, 2, 3);
  const borrow = borrowLandingActor(actor);
  expect(actor.root.parent).toBe(source);
  borrow.mount(other);
  expect(actor.root.parent).toBe(other);
  actor.root.position.setScalar(5);
  jaw.rotateX(0.3);
  borrow.dispose();
  expect(actor.root.parent).toBe(source);
  expect(actor.root.position.toArray()).toEqual([1, 2, 3]);
  expect(jaw.rotation.x).toBeCloseTo(0);
  expect(actor.dispose).not.toHaveBeenCalled();
});

it("keeps the life ring rescue ahead of the saucer lift and restores the actor on cleanup", () => {
  const actor = rig();
  const stage = new Scene();
  stage.add(actor.root);
  const effects = createUfoRescue(stage, new Vector3());
  const camera = new PerspectiveCamera();
  expect(ufoRescueBeat(1)).toMatchObject({ float: 1, beam: 0, lift: 0 });
  expect(ufoRescueBeat(2.55).beam).toBeGreaterThan(0.8);
  expect(ufoRescueBeat(4.02).lift).toBeGreaterThan(0.8);
  effects.update(5.1, actor, camera);
  expect(actor.root.visible).toBe(false);
  effects.dispose();
  expect(actor.root.visible).toBe(true);
  expect(stage.children).toEqual([actor.root]);
});

it("starts blackberry juice at the bite and never erases it during pickup", () => {
  expect(blackberryBeat(2.5).stained).toBe(false);
  expect(blackberryBeat(3.01).stained).toBe(true);
  expect(blackberryBeat(8.45)).toMatchObject({ stained: true, reach: 0, bite: 0 });
});
