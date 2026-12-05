/** Free source-owned GLTF resources and the privately cloned skeleton textures. */
import {
  BufferGeometry,
  Material,
  Mesh,
  SkinnedMesh,
  Texture,
  type Object3D,
  type Skeleton,
} from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";

/** Dispose shared geometry/materials after the last character releases the GLTF source. */
export function disposeGopherSource(source: GLTF): void {
  const geometry = new Set<{ dispose(): void }>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  const bitmaps = new Set<ImageBitmap>();
  for (const scene of source.scenes) {
    scene.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const shape: unknown = node.geometry;
      const material: unknown = node.material;
      if (shape instanceof BufferGeometry) geometry.add(shape);
      for (const item of Array.isArray(material) ? material : [material]) {
        if (item instanceof Material) materials.add(item);
      }
    });
  }
  for (const material of materials) {
    const properties: unknown[] = Object.values(material);
    for (const value of properties) if (value instanceof Texture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) {
    const image: unknown = texture.image;
    if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) bitmaps.add(image);
    texture.dispose();
  }
  for (const item of geometry) item.dispose();
  for (const bitmap of bitmaps) bitmap.close();
}

/** Cloned skinned primitives can share skeletons, but never bone textures with other rigs. */
export function disposeGopherSkeletons(root: Object3D): void {
  const skeletons = new Set<Skeleton>();
  root.traverse((node) => {
    if (node instanceof SkinnedMesh) skeletons.add(node.skeleton);
  });
  for (const skeleton of skeletons) skeleton.dispose();
}
