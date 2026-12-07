/** Deterministic preview of the real rough-sea landing and helicopter with a deli-prop insert. */
import { prepareReplayGag } from "../optionalReplayGags";
import {
  ACESFilmicToneMapping,
  AmbientLight,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from "three";
import { rotationForNorthU } from "../../panoramaNorth";
import { cinematicContactSeconds, fade } from "../../gopher/cinematicFlight";
import { loadGopher } from "../../gopher/gopherModel";
import { foregroundWater } from "../../gopher/oceanForegroundWater";
import { landingPhotoSurface } from "../../gopher/landingPhotoSurface";
import { oceanLandingImpact } from "../../gopher/oceanLandingImpact";
import { createOceanRescue, type OceanCameo } from "../../gopher/oceanRescue";
import { wildLandingBackdrop } from "../../gopher/wildLandingBackdrop";

export const rescueSplash = 0.52;

function isMesh(node: unknown): node is Mesh {
  return node instanceof Mesh;
}

function destroyGeometry(scene: Scene): void {
  const meshes = new Set<BufferGeometry>();
  const paint = new Set<Material>();
  scene.traverse((node) => {
    if (!isMesh(node)) return;
    meshes.add(node.geometry);
    if (Array.isArray(node.material)) for (const material of node.material) paint.add(material);
    else paint.add(node.material);
  });
  meshes.forEach((item) => {
    item.dispose();
  });
  paint.forEach((item) => {
    item.dispose();
  });
}

export async function mountRescueCameo(canvas: HTMLCanvasElement, cameo: OceanCameo = "sandwich") {
  await prepareReplayGag(cameo);
  const backdrop = wildLandingBackdrop("ocean");
  const [gopher, pano] = await Promise.all([
    loadGopher("classic", undefined, true),
    new TextureLoader().loadAsync(backdrop.href),
  ]);
  pano.colorSpace = SRGBColorSpace;
  pano.anisotropy = 6;
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(1);
  renderer.setSize(canvas.width, canvas.height, false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.21;
  const camera = new PerspectiveCamera(41, canvas.width / canvas.height, 0.07, 130);
  const scene = new Scene();
  const realisticOcean = landingPhotoSurface(pano, rotationForNorthU(backdrop.northU ?? 0.25), 1.8);
  const bright = new DirectionalLight(0xf7e1c4, 2.37);
  bright.position.set(-4.5, 6.4, 5.7);
  const edge = new DirectionalLight(0xaddefb, 1.28);
  edge.position.set(4.7, 4.2, -5.9);
  const sea = foregroundWater(pano);
  scene.add(
    new AmbientLight(0xd3ebff, 0.29),
    new HemisphereLight(0xe4eef7, 0x575b62, 1.29),
    bright,
    edge,
    sea.sea,
    gopher.root,
  );
  const touchdown = new Vector3(0, 0.19, 0);
  const anchor = { point: new Vector3(0, 0, 0), rotationY: 0 };
  const spray = oceanLandingImpact(scene, touchdown);
  const rescue = createOceanRescue(scene, touchdown, { cameo });
  const target = new Vector3();

  return {
    duration: rescueSplash + rescue.duration + 0.86,
    draw(seconds: number): void {
      const t = seconds - rescueSplash;
      const fall = 1 - fade(-0.54, 0.07, t);
      const settle = fade(-0.02, 0.48, t);
      sea.clock.value = seconds;
      camera.position.set(-1.35, 1.38 + fall * 0.35, 4.45);
      camera.fov = 41;
      target.set(0, 0.35 + fall * 0.2, 0);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      gopher.root.position.set(-0.34 * fall, -0.038 - 0.354 * settle + fall * 1.65, -0.11 * fall);
      gopher.root.rotation.set(-0.85 * fall, -0.21, 0.25 * fall);
      gopher.pose("Crash", 0.22 + 0.71 * fade(-0.48, 0.33, t), {
        clip: "Tumble",
        progress: 0.42 + 0.24 * fade(-0.5, -0.02, t),
        weight: fall,
      });
      rescue.update(t, gopher, camera);
      spray(cinematicContactSeconds + t);
      realisticOcean.paint(scene, camera, 1, gopher.root.position, anchor, true);
      renderer.render(scene, camera);
    },
    dispose(): void {
      rescue.dispose();
      realisticOcean.dispose();
      pano.dispose();
      gopher.root.removeFromParent();
      gopher.dispose();
      destroyGeometry(scene);
      renderer.dispose();
    },
  };
}
