/** Small Three.js builders and ownership for props created by an individual air gag. */
import {
  type Group,
  Mesh,
  InstancedMesh,
  SphereGeometry,
  MeshStandardMaterial,
  type ColorRepresentation,
  type Object3D,
  type BufferGeometry,
  type Material,
} from "three";

export const paint = (color: ColorRepresentation, roughness = 0.76) =>
  new MeshStandardMaterial({ color, roughness });

export function ellipse(
  root: Group,
  material: Material,
  x: number,
  y: number,
  z: number,
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  detail = 18,
): Mesh {
  const mesh = new Mesh(new SphereGeometry(1, detail, 12), material);
  mesh.position.set(x, y, z);
  mesh.scale.set(sizeX, sizeY, sizeZ);
  root.add(mesh);
  return mesh;
}

function isPropMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}

function releaseInstanceBuffer(node: Object3D): void {
  if (node instanceof InstancedMesh) node.dispose();
}

export function disposeAirProp(root: Object3D): void {
  root.removeFromParent();
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  root.traverse((node) => {
    if (!isPropMesh(node)) return;
    releaseInstanceBuffer(node);
    geometries.add(node.geometry);
    const list: Material[] = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of list) materials.add(material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}
