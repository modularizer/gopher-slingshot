/** The crew stays at one tunnel checkpoint and can be scrubbed without side effects. */
import { Group, Vector3 } from "three";
import { expect, it } from "vitest";
import { createTunnelWorkCrew } from "./tunnelWorkCrew";

it("shows a deterministic, off-center checkpoint only around the passage", () => {
  const scene = new Group();
  const anchor = new Vector3(0, -3, -11);
  const direction = new Vector3(0, -0.1, -4);
  const act = createTunnelWorkCrew(scene);
  const { root } = act;
  expect(root.visible).toBe(false);
  act.update(-0.3, anchor, direction);
  expect(root.visible).toBe(true);
  expect(root.position.toArray()).toEqual([-0.46, -3.31, -11]);
  const pose = root.children[0]?.rotation.z;
  act.update(0.1, anchor, direction);
  expect(root.children[0]?.rotation.z).not.toBe(pose);
  act.update(1.5, anchor, direction);
  expect(root.visible).toBe(false);
  act.update(-0.3, anchor, direction);
  expect(root.children[0]?.rotation.z).toBe(pose);
  expect(anchor.toArray()).toEqual([0, -3, -11]);
  act.dispose();
  expect(scene.children).toHaveLength(0);
});
