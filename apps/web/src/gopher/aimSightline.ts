/** Keep the mobile aiming camera clear when it orbits behind rooftop scenery. */
import { Box3, Ray, Vector3, type Object3D, type Scene } from "three";

export const roofRailsName = "Roof rail sightline blockers";

export function createAimSightline() {
  const bounds = new WeakMap<Object3D, Box3>();
  const ray = new Ray();
  const hit = new Vector3();
  const hidden: Object3D[] = [];
  return (scene: Scene, eye: Vector3, focus: Vector3, draw: () => void): void => {
    const rails = scene.getObjectByName(roofRailsName);
    if (!rails?.visible || !rails.parent?.visible) return draw();

    ray.origin.copy(eye);
    ray.direction.subVectors(focus, eye);
    const distance = ray.direction.length();
    ray.direction.normalize();
    for (const edge of rails.children) {
      if (!edge.visible) continue;
      let box = bounds.get(edge);
      if (!box) {
        box = new Box3().setFromObject(edge).expandByScalar(0.18);
        bounds.set(edge, box);
      }
      if (
        !box.containsPoint(eye) &&
        (!ray.intersectBox(box, hit) || eye.distanceTo(hit) >= distance)
      )
        continue;
      edge.visible = false;
      hidden.push(edge);
    }
    try {
      draw();
    } finally {
      for (const edge of hidden) edge.visible = true;
      hidden.length = 0;
    }
  };
}
