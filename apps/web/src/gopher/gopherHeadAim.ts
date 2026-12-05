/** Align the flight silhouette and muzzle without scaling bones or shearing the mesh. */
import { Quaternion, Vector3, type Object3D } from "three";

function createDirectionTurn() {
  const inverseParent = new Quaternion();
  const correction = new Quaternion();
  const partial = new Quaternion();
  const facing = new Vector3();
  const target = new Vector3();
  return (node: Object3D, from: Vector3, to: Vector3, weight: number): void => {
    inverseParent.identity();
    node.parent?.getWorldQuaternion(inverseParent).invert();
    facing.copy(from).applyQuaternion(inverseParent).normalize();
    target.copy(to).applyQuaternion(inverseParent).normalize();
    correction.setFromUnitVectors(facing, target);
    partial.identity().slerp(correction, weight);
    node.quaternion.premultiply(partial);
  };
}

/** Point hips-to-head along the path, then split the muzzle pitch between neck and head. */
export function headAim(
  root: Object3D,
  head: Object3D | undefined,
  hips?: Object3D,
  neck?: Object3D,
) {
  const turn = createDirectionTurn();
  const headRotation = new Quaternion();
  const authoredHead = new Quaternion();
  const authoredNeck = new Quaternion();
  const facing = new Vector3();
  const headPosition = new Vector3();
  const hipsPosition = new Vector3();
  let touched = false;

  function muzzle(): Vector3 {
    // The production head bone looks along local +Z, toward the muzzle.
    return facing
      .set(0, 0, 1)
      .applyQuaternion(head?.getWorldQuaternion(headRotation) ?? headRotation);
  }

  return {
    restore(): void {
      if (!touched) return;
      head?.quaternion.copy(authoredHead);
      neck?.quaternion.copy(authoredNeck);
      touched = false;
    },
    point(direction: Vector3, weight: number): void {
      if (!head || weight <= 0) return;
      if (hips) {
        head.getWorldPosition(headPosition);
        hips.getWorldPosition(hipsPosition);
        turn(root, headPosition.sub(hipsPosition), direction, weight);
      }
      authoredHead.copy(head.quaternion);
      if (neck) {
        authoredNeck.copy(neck.quaternion);
        turn(neck, muzzle(), direction, weight * 0.29);
      }
      turn(head, muzzle(), direction, weight);
      touched = true;
    },
  };
}
