/** Load a spherical panorama behind the modeled launch diorama. */
import {
  EquirectangularReflectionMapping,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  type Scene,
} from "three";
import type { LaunchSceneId } from "./launchScenes";
import { gameStageAsset, type StageAsset } from "./stageAssets";

export const dioramaSkies: Record<LaunchSceneId, number> = {
  forest: 0x23332e,
  street: 0x827c4a,
  empire: 0x293747,
  summit: 0x877552,
};

/** Turn a source image into a periodic longitude texture before the cube-map conversion. */
function continuousLongitude(image: HTMLImageElement): HTMLCanvasElement | HTMLImageElement {
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return image;
  ctx.drawImage(image, 0, 0);
  // Blend a narrow margin around the join. Away from the join, retain the authored image.
  const width = Math.max(1, Math.round(w * 0.035));
  const left = ctx.getImageData(0, 0, width, h);
  const right = ctx.getImageData(w - width, 0, width, h);
  blendLongitude(left, right);
  ctx.putImageData(left, 0, 0);
  ctx.putImageData(right, w - width, 0);
  return canvas;
}

function blendLongitude(left: ImageData, right: ImageData): void {
  const w = left.width;
  for (let y = 0; y < left.height; y++) {
    for (let x = 0; x < w; x++) {
      const t = 1 - x / w;
      const weight = 0.5 * t * t * (3 - 2 * t);
      for (let channel = 0; channel < 3; channel++) {
        const a = (y * w + x) * 4 + channel;
        const b = (y * w + w - 1 - x) * 4 + channel;
        const l = left.data[a] ?? 0;
        const r = right.data[b] ?? 0;
        left.data[a] = l + (r - l) * weight;
        right.data[b] = r + (l - r) * weight;
      }
    }
  }
}

/** Use a fixed-world, all-direction sky. Ambient fog remains on the foreground only. */
export function dioramaBackdrop(
  scene: Scene,
  id: LaunchSceneId,
  dark: boolean,
  asset: StageAsset = gameStageAsset,
): { ready: Promise<void>; dispose: () => void } {
  let active = true;
  let texture: Texture | undefined;
  const image = new Image();
  const ready = new Promise<void>((resolve) => {
    image.onload = () => {
      if (active && image.naturalWidth === image.naturalHeight * 2) {
        texture = new Texture(continuousLongitude(image));
        texture.mapping = EquirectangularReflectionMapping;
        texture.wrapS = RepeatWrapping;
        texture.colorSpace = SRGBColorSpace;
        texture.needsUpdate = true;
        scene.background = texture;
        scene.backgroundIntensity = dark ? 0.37 : 0.9;
        scene.backgroundRotation.y = Math.PI * 0.7;
      }
      resolve();
    };
    image.onerror = () => {
      resolve();
    };
    image.src = asset("launch-scenes/" + id + "-360.webp");
  });
  return {
    ready,
    dispose: () => {
      active = false;
      texture?.dispose();
    },
  };
}
