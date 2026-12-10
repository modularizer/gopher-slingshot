/** Scored replays use real landing scenery before any optional subjects appear. */
import { BufferAttribute, BufferGeometry, InstancedMesh, Mesh, Vector3 } from "three";
import { expect, it } from "vitest";
import { naturalArrivalEnvironment } from "./naturalArrivalEnvironment";

it("builds a detailed forest around the normal contact patch", () => {
  const contact = new Vector3(8, 0.19, -35);
  const stage = naturalArrivalEnvironment(contact, "forest");
  expect(stage.position.toArray()).toEqual([8, 0, -35]);
  const foliage = stage.children.filter((node) => node instanceof InstancedMesh);
  expect(foliage).toHaveLength(5);
  expect(foliage.reduce((total, group) => total + group.count, 0)).toBeGreaterThan(300);
  const ground = stage.children[0];
  if (!(ground instanceof Mesh) || !(ground.geometry instanceof BufferGeometry))
    throw new Error("Missing landing ground");
  const color: unknown = ground.geometry.getAttribute("color");
  if (!(color instanceof BufferAttribute)) throw new Error("Missing terrain colors");
  expect(color.count).toBeGreaterThan(1_000);
});

it("does not add dry terrain or vegetation to a water landing", () => {
  const stage = naturalArrivalEnvironment(new Vector3(0, 0.19, -35), "ocean");
  expect(stage.position.y).toBe(0);
  expect(stage.children).toHaveLength(1);
});
