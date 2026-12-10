/** Exercise the actual geometry and shared replay hooks without a WebGL fixture. */
import {
  Box3,
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
} from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { GopherModel } from "../../../gopher/gopherModel";
import { createDinosaurFlight, createDinosaurLanding, warmDinosaurModels } from "./dinosaurGag";

vi.mock("three/addons/loaders/GLTFLoader.js", () => ({
  GLTFLoader: class {
    async loadAsync(url: string): Promise<{ scene: Scene }> {
      const scene = new Scene();
      const size = url.includes("pteranodon")
        ? ([1.91, 0.885, 1.24] as const)
        : url.includes("triceratops")
          ? ([0.732, 1.311, 1.909] as const)
          : ([0.91, 1.594, 1.895] as const);
      scene.add(new Mesh(new BoxGeometry(...size), new MeshStandardMaterial()));
      return Promise.resolve({ scene });
    }
  },
}));

beforeAll(async () => warmDinosaurModels());

function viewer(): PerspectiveCamera {
  const camera = new PerspectiveCamera(40, 0.7, 0.04, 50);
  camera.position.set(0.2, 1.1, 3.3);
  camera.lookAt(0, 0.5, 0);
  return camera;
}

function rider(): GopherModel {
  return {
    root: new Group(),
    pose: vi.fn(),
    aimHeadAlong: vi.fn(),
    expressSulk: vi.fn(),
    seatLift: () => 0,
    dispose: vi.fn(),
  };
}

describe("paired prehistoric gag", () => {
  it("stages a full-wing pterodactyl alongside Jerry, lifts him, and releases before exit", () => {
    const scene = new Scene();
    const gopher = rider();
    const at = new Vector3(2, 4, -3);
    const camera = viewer();
    const act = createDinosaurFlight(gopher, scene, at);
    const bird = scene.getObjectByName("Pterodactyl carrying Jerry");
    if (!bird) throw new Error("Missing pterodactyl actor");
    expect(bird.visible).toBe(false);
    act.update(1.15, camera, 1);
    expect(bird.visible).toBe(true);
    expect(bird.position.x).toBeLessThan(gopher.root.position.x - 0.8);
    act.update(3.1, camera, 1);
    expect(gopher.root.position.y).toBeGreaterThan(at.y + 0.27);
    expect(bird.position.x).toBeCloseTo(gopher.root.position.x);
    const size = new Box3().setFromObject(bird).getSize(new Vector3());
    expect(size.x).toBeGreaterThan(3.4);
    expect(bird.position.y - gopher.root.position.y).toBeGreaterThan(0.82);
    act.update(6.9, camera, 1);
    expect(gopher.root.position.y).toBe(at.y);
    expect(bird.visible).toBe(false);
    act.dispose();
    expect(bird.parent).toBeNull();
  });

  it("reveals two ground actors only after actual touchdown and frames them on a phone", () => {
    const scene = new Scene();
    const camera = viewer();
    const landing = createDinosaurLanding(scene, new Vector3());
    const dinosaurs = scene.children.filter((actor) => actor.name.startsWith("Landing "));
    expect(dinosaurs.map((actor) => actor.name)).toEqual([
      "Landing tyrannosaur",
      "Landing triceratops",
    ]);
    landing.update(-0.4, camera);
    expect(dinosaurs.every((actor) => !actor.visible)).toBe(true);
    landing.update(2.15, camera);
    camera.updateMatrixWorld();
    expect(dinosaurs.every((actor) => actor.visible)).toBe(true);
    for (const actor of dinosaurs) {
      const box = new Box3().setFromObject(actor);
      expect(box.min.y).toBeCloseTo(-0.19, 1);
      const center = box.getCenter(new Vector3()).project(camera);
      expect(Math.abs(center.x)).toBeLessThan(1);
      expect(Math.abs(center.y)).toBeLessThan(1);
    }
    const shadows = scene.children.filter((child) => child instanceof Mesh);
    expect(shadows).toHaveLength(2);
    expect(shadows.every((shadow) => shadow.position.y > -0.19 && shadow.visible)).toBe(true);
    const releases = shadows.map((shadow) => vi.spyOn(shadow.geometry, "dispose"));
    landing.dispose();
    expect(scene.children).toHaveLength(0);
    for (const spy of releases) expect(spy).toHaveBeenCalledOnce();
  });
});
