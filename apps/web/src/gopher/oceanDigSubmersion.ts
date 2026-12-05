/** Clip only the local swimmer where rough water covers their body. */
import { Mesh, Plane, Vector3, type Material, type Object3D } from "three";

function isMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}

export function createDigSubmersion(rider: Object3D, waterline: number) {
  const line = new Plane(new Vector3(0, 1, 0), -waterline);
  const owned = new Map<Material, Material>();
  const originals = new Map<Mesh, Material | Material[]>();
  let active = false;
  let scanned = false;

  function coated(source: Material): Material {
    const prior = owned.get(source);
    if (prior) return prior;
    const local = source.clone();
    local.clippingPlanes = [line];
    owned.set(source, local);
    return local;
  }

  function update(next: boolean): void {
    if (next === active) return;
    if (!scanned) {
      rider.traverse((node) => {
        if (isMesh(node)) originals.set(node, node.material);
      });
      scanned = true;
    }
    active = next;
    for (const [mesh, source] of originals)
      mesh.material = next ? (Array.isArray(source) ? source.map(coated) : coated(source)) : source;
  }

  return {
    update,
    dispose(): void {
      update(false);
      for (const material of owned.values()) material.dispose();
      owned.clear();
      originals.clear();
    },
  };
}
