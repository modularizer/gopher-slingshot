/** Review the actual in-scene apex action, starting a beat before the normal weightless moment. */
import { prepareReplayGag } from "../optionalReplayGags";
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Group,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { warmCinematicEarth } from "../../gopher/cinematicEarth";
import { createCinematicReplay } from "../../gopher/cinematicReplay";
import { loadGopher } from "../../gopher/gopherModel";
import { APEX_GAG_PLAY_SECONDS, type ApexCameoId } from "./apexGagTiming";

export async function mountApexFilm(canvas: HTMLCanvasElement, apexCameo: ApexCameoId) {
  await prepareReplayGag(apexCameo);
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const width = canvas.width || 960,
    height = canvas.height || 600;
  renderer.setSize(width, height, false);
  const camera = new PerspectiveCamera(35, width / height, 0.045, 174);
  const gopher = await loadGopher("classic", undefined, true);
  await warmCinematicEarth().catch(() => undefined);
  const launchScene = new Scene();
  launchScene.background = new Color("#0c2039");
  const film = createCinematicReplay(
    gopher,
    {
      position: new Vector3(0, 1.25, 0),
      rotation: gopher.root.quaternion.clone(),
      velocity: new Vector3(0, 24, -17),
      cameraPosition: new Vector3(0, 3.2, 4),
      cameraDirection: new Vector3(0, -0.35, -1).normalize(),
    },
    {
      launcher: "planet",
      power: 0.98,
      elevation: 68,
      impact: "ground",
      scenery: "summit",
      apexCameo,
    },
    camera.fov,
    launchScene,
    new Group(),
  );
  const apexAt = film.route.playbackTime(film.route.apex);
  const at = new Vector3();
  film.route.sample(film.route.apex, at, new Vector3());
  const light = new DirectionalLight("#fff1d1", 1.4);
  light.target.position.copy(at);
  light.position.copy(at).add(new Vector3(-1.3, 2.9, 3.8));
  film.scene.add(light.target, light);
  const lead = 0.45;
  const duration = lead + APEX_GAG_PLAY_SECONDS + 0.75;
  return {
    duration,
    draw(seconds: number): void {
      const t = Math.max(0, Math.min(duration, seconds));
      film.update(Math.max(0, apexAt - lead + t), camera, "Front");
      renderer.render(film.scene, camera);
    },
    dispose(): void {
      film.dispose();
      gopher.dispose();
      renderer.dispose();
    },
  };
}

export function mountApexCameo(canvas: HTMLCanvasElement) {
  return mountApexFilm(canvas, "burrow");
}
