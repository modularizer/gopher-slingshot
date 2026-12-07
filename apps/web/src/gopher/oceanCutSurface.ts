/** Common stock water and panorama for optional ocean rescues. */
import { SRGBColorSpace, TextureLoader, Vector3, type PerspectiveCamera, type Scene } from "three";
import { rotationForNorthU } from "../panoramaNorth";
import { landingPhotoSurface } from "./landingPhotoSurface";
import { foregroundWater } from "./oceanForegroundWater";
import { wildLandingBackdrop } from "./wildLandingBackdrop";

export async function oceanCutSurface(scene: Scene, name = "whale-stock-moving-ocean") {
  const stock = wildLandingBackdrop("ocean");
  const pano = await new TextureLoader().loadAsync(stock.href);
  pano.colorSpace = SRGBColorSpace;
  pano.anisotropy = 6;
  const { sea, clock } = foregroundWater(pano);
  sea.name = name;
  scene.add(sea);
  const view = landingPhotoSurface(pano, rotationForNorthU(stock.northU ?? 0.25), 1.8);
  const anchor = { point: new Vector3(), rotationY: 0 };
  return {
    update(t: number, visible: boolean, camera: PerspectiveCamera, rider: Vector3): void {
      sea.visible = visible;
      if (visible) {
        clock.value = t;
        view.paint(scene, camera, 1, rider, anchor, true);
      } else view.remove();
    },
    dispose(): void {
      view.dispose();
      sea.removeFromParent();
      sea.geometry.dispose();
      sea.material.dispose();
      pano.dispose();
    },
  };
}
