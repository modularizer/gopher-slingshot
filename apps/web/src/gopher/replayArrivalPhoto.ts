/** Render the closest licensed photograph at the end of a scored replay, independent of physics. */
import {
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  type Scene,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
} from "three";
import type { GeoPoint } from "@gopher/engine";
import { arrivalAsset } from "../googleArrival";
import { panoramaApi, photoPoint, type ScenePhoto } from "../mapillaryPhotos";
import { photoNorthU, rotationForNorthU } from "../panoramaNorth";
import { fade } from "./cinematicFlight";

export interface ReplayPhotoCredit {
  photo: ScenePhoto;
  distance: number;
  reportUrl?: string;
}
const districtName = "authored arrival scenery";
export { districtName };

async function loadPhoto(point: GeoPoint, radius: number, signal: AbortSignal) {
  const loaded = await arrivalAsset(photoPoint(point), radius, signal);
  if (!loaded) return;
  const northU = photoNorthU(loaded.photo);
  if (northU === undefined) return;
  signal.throwIfAborted();
  const image = await createImageBitmap(
    loaded.canvas ?? (await (await panoramaApi()).photoBytes(loaded.photo, signal)),
    { imageOrientation: "flipY" },
  );
  if (signal.aborted || image.width < 900 || Math.abs(image.width / image.height - 2) > 0.035) {
    image.close();
    return;
  }
  const texture = new Texture(image);
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  const geometry = new SphereGeometry(1, 48, 24);
  geometry.scale(1, 1, -1);
  const material = new MeshBasicMaterial({
    map: texture,
    fog: false,
    toneMapped: false,
    transparent: true,
    depthWrite: false,
  });
  const sphere = new Mesh(geometry, material);
  sphere.rotation.y = rotationForNorthU(northU);
  sphere.frustumCulled = false;
  sphere.renderOrder = -79;
  return {
    sphere,
    credit: {
      photo: loaded.photo,
      distance: loaded.distance,
      ...(loaded.reportUrl ? { reportUrl: loaded.reportUrl } : {}),
    },
    dispose(): void {
      sphere.removeFromParent();
      geometry.dispose();
      material.dispose();
      texture.dispose();
      image.close();
    },
  };
}

export function createReplayArrivalPhoto(point: GeoPoint | undefined, radius = 50) {
  const lifetime = new AbortController();
  const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(8500)]);
  let ready: Awaited<ReturnType<typeof loadPhoto>>;
  if (point)
    void loadPhoto(point, radius, signal)
      .then((value) => {
        if (lifetime.signal.aborted) {
          value?.dispose();
          return;
        }
        ready = value;
      })
      .catch(() => {});
  function paint(
    scene: Scene,
    camera: PerspectiveCamera,
    amount: number,
  ): ReplayPhotoCredit | undefined {
    if (!ready || amount <= 0) {
      ready?.sphere.removeFromParent();
      return undefined;
    }
    const { sphere, credit } = ready;
    if (sphere.parent !== scene) scene.add(sphere);
    sphere.position.copy(camera.position);
    sphere.scale.setScalar(Math.min(95, camera.far * 0.79));
    sphere.material.opacity = amount;
    const district = scene.getObjectByName(districtName);
    if (district && amount >= 0.72) district.visible = false;
    return credit;
  }
  return {
    paint,
    dispose(): void {
      lifetime.abort();
      ready?.dispose();
    },
  };
}

export function replayPhotoBlend(mode: "flight" | "tunnel", time: number, contact: number): number {
  return mode === "tunnel"
    ? fade(contact, contact + 0.75, time)
    : fade(contact - 0.12, contact + 0.38, time);
}
