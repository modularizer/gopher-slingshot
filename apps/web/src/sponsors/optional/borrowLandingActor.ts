/** Alternate landing scenes borrow the active gopher; preparation must not detach the live rig. */
import { Mesh, type Object3D } from "three";
import type { GopherModel } from "../../gopher/gopherModel";

function snapshot(object: Object3D): () => void {
  const position = object.position.clone();
  const orientation = object.quaternion.clone();
  const scale = object.scale.clone();
  const visible = object.visible;
  const morphs = object instanceof Mesh ? object.morphTargetInfluences?.slice() : undefined;
  return () => {
    object.position.copy(position);
    object.quaternion.copy(orientation);
    object.scale.copy(scale);
    object.visible = visible;
    if (object instanceof Mesh && object.morphTargetInfluences && morphs) {
      for (const [index, influence] of morphs.entries())
        object.morphTargetInfluences[index] = influence;
    }
  };
}

export function borrowLandingActor(actor: GopherModel) {
  let restore: (() => void) | undefined;
  return {
    mount(stage: Object3D): void {
      if (restore) return;
      const root = actor.root;
      const from = root.parent;
      const saved: Array<() => void> = [];
      root.traverse((node) => saved.push(snapshot(node)));
      stage.add(root);
      restore = () => {
        if (from) from.add(root);
        else root.removeFromParent();
        for (const apply of saved) apply();
      };
    },
    dispose(): void {
      restore?.();
      restore = undefined;
    },
  };
}
