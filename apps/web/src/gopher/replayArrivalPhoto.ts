/** Render the closest licensed photograph at the end of a scored replay, independent of physics. */
import {
  Mesh,
  Material,
  type PerspectiveCamera,
  type Scene,
  SRGBColorSpace,
  Texture,
  type Vector3,
} from "three";
import type { GeoPoint } from "@gopher/engine";
import { arrivalAsset } from "../googleArrival";
import { panoramaApi, photoPoint, type ScenePhoto } from "../mapillaryPhotos";
import { photoNorthU, rotationForNorthU } from "../panoramaNorth";
import { fade } from "./cinematicFlight";
import { landingPhotoSurface } from "./landingPhotoSurface";
import type { LandingPhotoFrame } from "./landingPhotoFrame";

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
  const surface = landingPhotoSurface(
    texture,
    rotationForNorthU(northU),
    loaded.photo.captureHeight,
  );
  return {
    surface,
    credit: {
      photo: loaded.photo,
      distance: loaded.distance,
      ...(loaded.reportUrl ? { reportUrl: loaded.reportUrl } : {}),
    },
    dispose(): void {
      surface.dispose();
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
  let active = false;
  const district = sceneryFade();
  function paint(
    scene: Scene,
    camera: PerspectiveCamera,
    frame: LandingPhotoFrame,
    rider: Vector3,
  ): ReplayPhotoCredit | undefined {
    if (frame.amount <= 0) {
      ready?.surface.remove();
      district(scene, 0);
      active = false;
      return undefined;
    }
    if (!ready || (!active && !frame.mayBegin)) return undefined;
    active = true;
    ready.surface.paint(scene, camera, frame.amount, rider, frame.anchor);
    district(scene, frame.amount);
    return ready.credit;
  }
  return {
    paint,
    dispose(): void {
      lifetime.abort();
      ready?.dispose();
    },
  };
}

function sceneryFade() {
  let previous: Scene | undefined;
  const original = new Map<Material, { opacity: number; transparent: boolean }>();
  return (scene: Scene, amount: number): void => {
    const authored = scene.getObjectByName(districtName);
    if (!authored || (amount === 0 && previous !== scene)) return;
    if (previous !== scene) {
      previous = scene;
      original.clear();
      authored.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const materials: unknown[] = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials)
          if (material instanceof Material)
            original.set(material, {
              opacity: material.opacity,
              transparent: material.transparent,
            });
      });
    }
    // Clear the placeholder buildings early so they do not ghost over the photographed street.
    const authoredAmount = 1 - fade(0, 0.3, amount);
    if (authoredAmount === 0) authored.visible = false;
    for (const [material, prior] of original) {
      material.opacity = prior.opacity * authoredAmount;
      material.transparent = amount > 0 || prior.transparent;
    }
  };
}

/** Publish changes once for both accessibility credits and replay diagnostics. */
export function reportArrivalCredit(canvas: HTMLCanvasElement) {
  let previous: ReplayPhotoCredit | undefined;
  return (
    credit: ReplayPhotoCredit | undefined,
    show?: (next: ReplayPhotoCredit | undefined) => void,
  ): void => {
    if (credit === previous) return;
    previous = credit;
    if (credit) canvas.dataset.arrivalPhoto = credit.photo.id;
    else delete canvas.dataset.arrivalPhoto;
    show?.(credit);
  };
}
