/** Optional gags own their generated props, but not asset-pool performers. */
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Scene } from "three";
import { expect, it, vi } from "vitest";
import { disposeAirProp } from "./airProps";
import { loadAirPerformer } from "./airPerformer";
import type { GopherModel } from "../../gopher/gopherModel";

const model = vi.hoisted(() => ({ load: vi.fn<() => Promise<GopherModel>>() }));
vi.mock("../../gopher/gopherModel", () => ({ loadStarterGopher: model.load }));

function testActor() {
  const actor: GopherModel = {
    root: new Group(),
    pose: vi.fn(),
    aimHeadAlong: vi.fn(),
    expressSulk: vi.fn(),
    seatLift: vi.fn(() => 0),
    dispose: vi.fn(),
  };
  return actor;
}

it("detaches generated props and disposes shared geometry and materials exactly once", () => {
  const stage = new Scene();
  const root = new Group();
  const geometry = new BoxGeometry();
  const material = new MeshBasicMaterial();
  const releaseGeometry = vi.spyOn(geometry, "dispose");
  const releaseMaterial = vi.spyOn(material, "dispose");
  root.add(new Mesh(geometry, material), new Mesh(geometry, [material]));
  stage.add(root);
  disposeAirProp(root);
  expect(stage.children).toHaveLength(0);
  expect(releaseGeometry).toHaveBeenCalledTimes(1);
  expect(releaseMaterial).toHaveBeenCalledTimes(1);
});

it("drops an actor arriving after the optional replay was disposed", async () => {
  const actor = testActor();
  const released = vi.spyOn(actor, "dispose");
  model.load.mockResolvedValueOnce(actor);
  const slot = new Group();
  const cameo = loadAirPerformer("pilot", slot);
  cameo.dispose();
  await Promise.resolve();
  expect(slot.children).toHaveLength(0);
  expect(released).toHaveBeenCalledTimes(1);
});

it("mounts successful actors only in the selected optional set, then releases them", async () => {
  const actor = testActor();
  const released = vi.spyOn(actor, "dispose");
  model.load.mockResolvedValueOnce(actor);
  const slot = new Group();
  const cameo = loadAirPerformer("astronaut", slot);
  await Promise.resolve();
  expect(cameo.actor()).toBe(actor);
  expect(slot.children).toEqual([actor.root]);
  cameo.dispose();
  expect(slot.children).toHaveLength(0);
  expect(released).toHaveBeenCalledTimes(1);
});
