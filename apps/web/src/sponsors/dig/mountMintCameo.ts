/** Review harness: use the exact in-game exit, buddy, camera and mint tin, with a replay scrubber. */
import { prepareReplayGag } from "../optionalReplayGags";
import {
  ACESFilmicToneMapping,
  PerspectiveCamera,
  Quaternion,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from "three";
import { createCinematicTunnel, cinematicTunnelSeconds } from "../../gopher/cinematicTunnel";
import { loadGopher } from "../../gopher/gopherModel";
import { tunnelPopSeconds } from "../../gopher/cinematicTunnelPath";
import { landingPhotoSurface } from "../../gopher/landingPhotoSurface";
import { districtName } from "../../gopher/replayArrivalPhoto";
import { wildLandingBackdrop } from "../../gopher/wildLandingBackdrop";
import { DIG_CAMEO_EXTRA_SECONDS, mintEase } from "./mintTiming";

const lastTunnelSeconds = 5.64;

/** Start shortly before the underground burst and end just after the gag beat. */
export async function mountMintCameo(canvas: HTMLCanvasElement) {
  await prepareReplayGag("mint");
  const panoUrl = wildLandingBackdrop("forest").href;
  const [gopher, panorama] = await Promise.all([
    loadGopher("classic", undefined, true),
    new TextureLoader().loadAsync(panoUrl),
  ]);
  panorama.colorSpace = SRGBColorSpace;
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  const camera = new PerspectiveCamera(37, canvas.width / canvas.height, 0.05, 115);
  const show = createCinematicTunnel(
    gopher,
    {
      position: new Vector3(0, 0.24, 0),
      rotation: new Quaternion(),
      cameraPosition: new Vector3(4.1, 1.12, 2.4),
      cameraDirection: new Vector3(-4.1, -0.74, -2.4).normalize(),
      velocity: new Vector3(0, -1.1, -3.7),
    },
    "forest",
    37,
    115,
    "mint",
  );
  const forest = landingPhotoSurface(panorama, 0, 1.8);
  const exterior = show.scene.getObjectByName(districtName);
  const anchor = {
    point: show.touchdown.clone().add(new Vector3(0, -0.19, 0)),
    rotationY: 0,
    hole: show.exit,
  };
  return {
    duration: cinematicTunnelSeconds + DIG_CAMEO_EXTRA_SECONDS - lastTunnelSeconds,
    draw(seconds: number): void {
      const t = lastTunnelSeconds + seconds;
      show.update(t, camera);
      const blend = mintEase(tunnelPopSeconds + 0.05, tunnelPopSeconds + 0.3, t);
      if (exterior) exterior.visible = blend < 1;
      if (blend > 0) forest.paint(show.scene, camera, blend, gopher.root.position, anchor);
      else forest.remove();
      renderer.render(show.scene, camera);
    },
    dispose(): void {
      forest.dispose();
      panorama.dispose();
      show.dispose();
      gopher.dispose();
      renderer.dispose();
    },
  };
}
