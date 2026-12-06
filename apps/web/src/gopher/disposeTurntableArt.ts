/** Release WebGL resources owned by the wardrobe scene. */
import { Mesh, Texture, type Object3D } from "three";

function isMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}
export function disposeTurntableArt(root: Object3D): void {
  root.traverse((node) => {
    if (!isMesh(node)) return;
    node.geometry.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if ("map" in material && material.map instanceof Texture) material.map.dispose();
      material.dispose();
    }
  });
}
