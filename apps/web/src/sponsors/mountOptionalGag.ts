/** A faulty prop must not break the base scene, even if it attached something before throwing. */
import { InstancedMesh, Sprite, type Object3D } from "three";
import { disposeTurntableArt } from "../gopher/disposeTurntableArt";

function removeGagArt(root: Object3D): void {
  disposeTurntableArt(root);
  root.traverse((node) => {
    if (node instanceof Sprite) {
      node.material.map?.dispose();
      node.material.dispose();
    }
    if (node instanceof InstancedMesh) node.dispose();
  });
  root.removeFromParent();
}

export function mountOptionalGag<T>(
  mount: () => T,
  ...parents: (Object3D | null | undefined)[]
): T | undefined {
  const before = parents.map((parent) => ({
    parent,
    children: new Set(parent?.children),
  }));
  try {
    return mount();
  } catch {
    for (const { parent, children } of before) {
      for (const node of parent?.children.slice() ?? []) {
        if (!children.has(node)) removeGagArt(node);
      }
    }
    return undefined;
  }
}
