/** Project a licensed street panorama onto the ground instead of painting grass over it. */
import { EquirectangularReflectionMapping, SRGBColorSpace, Texture, type Scene } from "three";
import { GroundedSkybox } from "three/addons/objects/GroundedSkybox.js";
import { panoramaApi, type ScenePhoto } from "../mapillaryPhotos";
import { photoNorthU, rotationForNorthU } from "../panoramaNorth";
import { contactShadow } from "./dioramaFloor";

export interface StagePhotoRequest {
  load(): Promise<ScenePhoto | null>;
  show(photo: ScenePhoto): void;
}
export async function mountPhotoGround(
  scene: Scene,
  photo: ScenePhoto,
  signal: AbortSignal,
): Promise<() => void> {
  const northU = photoNorthU(photo);
  if (northU === undefined)
    throw new Error("Panorama has no known north; refusing to misalign it.");
  const blob = await (await panoramaApi()).photoBytes(photo, signal);
  const image = await createImageBitmap(blob, { imageOrientation: "flipY" });
  if (signal.aborted || image.width < 900 || Math.abs(image.width / image.height - 2) > 0.035) {
    image.close();
    throw new Error("Image is not a usable spherical panorama.");
  }
  const texture = new Texture(image);
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  texture.mapping = EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  scene.background = texture;
  scene.backgroundRotation.y = rotationForNorthU(northU);
  const disposeGround =
    photo.centerHeading !== undefined
      ? projectGround(scene, texture, photo.captureHeight)
      : undefined;
  const shadow = new GroundedPhotoShadow();
  scene.userData.photoGround = true;
  scene.add(shadow.root);
  return () => {
    delete scene.userData.photoGround;
    scene.background = null;
    scene.remove(shadow.root);
    disposeGround?.();
    shadow.dispose();
    texture.dispose();
    image.close();
  };
}

function projectGround(
  scene: Scene,
  texture: Texture,
  captureHeight: number | undefined,
): () => void {
  const height = Math.max(1.4, Math.min(3, captureHeight ?? 2.15));
  const sky = new GroundedSkybox(texture, height, 48, 54);
  sky.position.set(4.26, height - 0.012, 2.23);
  sky.rotation.y = scene.backgroundRotation.y;
  sky.material.fog = false;
  sky.material.toneMapped = false;
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  scene.add(sky);
  return () => {
    scene.remove(sky);
    sky.geometry.dispose();
    sky.material.dispose();
  };
}

import { Group, Mesh, type Object3D } from "three";
function hasResources(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}
class GroundedPhotoShadow {
  readonly root = new Group();
  private readonly remove = contactShadow(this.root);
  dispose(): void {
    this.remove();
    this.root.traverse((node) => {
      if (hasResources(node)) {
        node.geometry.dispose();
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        materials.forEach((material) => {
          material.dispose();
        });
      }
    });
  }
}
