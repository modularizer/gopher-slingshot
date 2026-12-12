/** Hit the movable mascot in local coordinates, independent of camera and lobby layout. */
import { Box3, Matrix4, Ray, Vector3, type Object3D } from "three";

const mascot = new Box3(new Vector3(-0.47, -0.2, -0.36), new Vector3(0.68, 1.14, 0.55));

/** Reuse the hit proxy and scratch objects on both pointer hover and tap. */
export function operatorHitTest(root: Object3D) {
  const inverse = new Matrix4();
  const local = new Ray();
  const point = new Vector3();
  return (ray: Ray): boolean => {
    root.updateWorldMatrix(true, false);
    inverse.copy(root.matrixWorld).invert();
    local.copy(ray).applyMatrix4(inverse);
    return local.intersectBox(mascot, point) !== null;
  };
}
