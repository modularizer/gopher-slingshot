/** Observer frames follow the animated head, with one rim in front of each eye. */
import {
  Bone,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { attachObserverGlasses } from "./observerGlasses";

describe("observer eyewear", () => {
  it("fits both eyes in head space and moves when the head turns", () => {
    const root = new Group();
    root.position.set(0, 1.1, -0.4);
    root.scale.setScalar(0.34);
    const head = new Bone();
    head.name = "Head";
    head.position.y = 2;
    head.rotation.y = 0.31;
    root.add(head);
    for (const x of [-0.24, 0.24]) {
      const eye = new Mesh(new SphereGeometry(0.13, 20, 12), new MeshBasicMaterial());
      eye.name = "White_sclera";
      eye.position.set(x, 0.14, 0.4);
      head.add(eye);
    }

    const glasses = attachObserverGlasses(root);
    expect(glasses.parent).toBe(head);
    const rims = glasses.children.filter(
      (object) =>
        object instanceof Mesh &&
        object.geometry instanceof TorusGeometry &&
        object.name === "Glasses rim",
    );
    expect(rims.map(({ position }) => position.x)).toEqual([
      expect.closeTo(-0.24, 2),
      expect.closeTo(0.24, 2),
    ]);
    for (const rim of rims) expect(rim.position.z).toBeGreaterThan(0.53);
    const left = rims[0];
    if (!left) throw new Error("Expected a left rim");
    const before = left.getWorldPosition(new Vector3());
    head.rotation.y += 0.45;
    const after = left.getWorldPosition(new Vector3());
    expect(before.distanceTo(after)).toBeGreaterThan(0.05);
  });
});
