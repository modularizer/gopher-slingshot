/** Rig-only preview using the production model loader and the same controls as the stage. */
import {
  ACESFilmicToneMapping,
  CircleGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import { loadGopher, type GopherModel } from "../src/gopher/gopherModel";
import type { StageAsset } from "../src/gopher/stageAssets";
import { connectViewerCamera, type CameraActions } from "./viewerCamera";

export function mountRig(
  canvas: HTMLCanvasElement,
  costume: string,
  asset: StageAsset,
  pose: (model: GopherModel, seconds: number) => void,
  ready: (status: "ready" | "unavailable") => void,
  actions: (camera: CameraActions) => void,
): () => void {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const camera = new PerspectiveCamera(37, 1, 0.05, 32);
  const controls = connectViewerCamera(camera, canvas, true, actions);
  const scene = new Scene();
  scene.background = new Color(0x263845);
  const floor = new Mesh(new CircleGeometry(0.74, 52), new MeshBasicMaterial({ color: 0x304b51 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.015;
  const key = new DirectionalLight(0xffe4dc, 3);
  key.position.set(-2, 4, 3);
  scene.add(floor, new HemisphereLight(0xd8adbf, 0x836af3, 2.2), key);
  const resize = new ResizeObserver(() => {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  });
  resize.observe(canvas);
  let active = true;
  let frame = 0;
  let model: GopherModel | undefined;
  let last = 0;
  let painted = false;
  function draw(now: number): void {
    if (!model || !active) return;
    pose(model, last === 0 ? 0 : Math.min(0.05, (now - last) / 1000));
    last = now;
    controls.update();
    renderer.render(scene, camera);
    if (!painted) {
      ready("ready");
      painted = true;
    }
    frame = requestAnimationFrame(draw);
  }
  const unavailable = (error: unknown): void => {
    if (!active) return;
    console.warn("Rig preview unavailable", error);
    ready("unavailable");
  };
  void loadGopher(costume, asset)
    .then((loaded) => {
      if (!active) {
        loaded.dispose();
        return;
      }
      model = loaded;
      scene.add(model.root);
      draw(performance.now());
    })
    .catch(unavailable);
  canvas.addEventListener("webglcontextlost", unavailable);
  return () => {
    active = false;
    cancelAnimationFrame(frame);
    resize.disconnect();
    controls.dispose();
    canvas.removeEventListener("webglcontextlost", unavailable);
    model?.dispose();
    floor.geometry.dispose();
    floor.material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
