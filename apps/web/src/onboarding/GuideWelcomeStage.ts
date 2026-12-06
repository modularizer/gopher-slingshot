/** Draw the lightweight Classic rig and play the original Wave on its shared skeleton. */
import {
  ACESFilmicToneMapping,
  AmbientLight,
  Bone,
  CylinderGeometry,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  Quaternion,
  Scene,
  WebGLRenderer,
} from "three";
import { loadGopher, type GopherModel } from "../gopher/gopherModel";
import { fitRenderBuffer } from "../gopher/renderBudget";
import { starterStageAsset } from "../gopher/stageAssets";
import { visibleFrames } from "../gopher/visibleFrames";
import { classicWelcomeWave } from "./GuideWelcomeWave";
import { landingTongue, mountHomePlay } from "./HomeGopherMotion";

const waveDurationMs = 2_000;
const introHoldMs = 400;

function stage(camera: OrthographicCamera) {
  const scene = new Scene();
  camera.position.set(0.31, 0.85, 3.7);
  camera.lookAt(0, 0.49, 0);
  const key = new DirectionalLight(0xffe0ab, 3.4);
  key.position.set(-2, 4, 2);
  const rim = new DirectionalLight(0xb8ffd0, 2.3);
  rim.position.set(0.8, 2, -2);
  const fill = new DirectionalLight(0x9dd0f2, 0.95);
  fill.position.set(2, 0.7, 2);
  const plinth = new Mesh(
    new CylinderGeometry(0.49, 0.55, 0.11, 48),
    new MeshStandardMaterial({ color: 0x263d32, metalness: 0.17, roughness: 0.66 }),
  );
  plinth.position.y = -0.06;
  scene.add(new AmbientLight(0xc8d9d2, 1.05), key, rim, fill, plinth);
  return {
    scene,
    dispose(): void {
      plinth.geometry.dispose();
      plinth.material.dispose();
    },
  };
}

function playWave(model: GopherModel) {
  const joints = classicWelcomeWave.flatMap(({ bone, poses }) => {
    const joint = model.root.getObjectByName(bone);
    return joint instanceof Bone ? [{ joint, poses, rest: joint.quaternion.clone() }] : [];
  });
  if (joints.length !== classicWelcomeWave.length)
    throw new Error("Welcome rig is missing a wave joint.");
  const sample = new Quaternion();
  const end = new Quaternion();
  return (progress: number): void => {
    for (const { joint, poses, rest } of joints) {
      const frame = progress * (poses.length - 1);
      const index = Math.floor(frame);
      const a = poses[index];
      const b = poses[index + 1] ?? a;
      if (!a || !b) continue;
      sample.fromArray(a).normalize();
      end.fromArray(b).normalize();
      sample.slerp(end, frame - index);
      const blend = Math.min(1, progress * 8, (1 - progress) * 8);
      joint.quaternion.copy(rest).slerp(sample, blend);
    }
  };
}

function nextWaveFrame(progress: number, elapsed: number): number | undefined {
  return progress >= 1 ? undefined : Math.max(0, -elapsed);
}

function rendererFor(canvas: HTMLCanvasElement): WebGLRenderer | undefined {
  try {
    const renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "low-power",
    });
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    return renderer;
  } catch {
    return undefined;
  }
}

/** Mount the stage asynchronously; keep the poster if anything prevents a completed paint. */
export function mountGuideWelcome(
  canvas: HTMLCanvasElement,
  readiness: (ready: boolean) => void,
  playHost?: HTMLElement,
): () => void {
  const activeRenderer = rendererFor(canvas);
  if (!activeRenderer) return () => undefined;
  const renderer = activeRenderer;
  const camera = new OrthographicCamera();
  const art = stage(camera);
  let model: GopherModel | undefined;
  let wave: ReturnType<typeof playWave> | undefined;
  let began: number | undefined;
  let disposed = false;
  let unavailable = false;
  let lastPaint = 0;
  const frames = visibleFrames(canvas, draw);
  const play = playHost ? mountHomePlay(playHost, frames.wake) : undefined;
  let tongue: ReturnType<typeof landingTongue>;

  function resize(): void {
    fitRenderBuffer(renderer, canvas);
    const aspect = Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight);
    const halfHeight = 0.545;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.updateProjectionMatrix();
    frames.wake();
  }

  function draw(now: number): number | undefined {
    if (!model || !wave || unavailable) return undefined;
    if (lastPaint && now - lastPaint < 31) return 0;
    lastPaint = now;
    const first = began === undefined;
    began ??= now;
    const elapsed = now - began - introHoldMs;
    const progress = Math.max(0, Math.min(1, elapsed / waveDurationMs));
    wave(progress);
    const playing = play?.pose(model, now, tongue);
    renderer.render(art.scene, camera);
    canvas.dataset.welcomeWave = progress.toFixed(2);
    if (first) readiness(true);
    return playing ? 0 : nextWaveFrame(progress, elapsed);
  }

  function fail(): void {
    unavailable = true;
    readiness(false);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  canvas.addEventListener("webglcontextlost", fail);
  void loadGopher("classic", starterStageAsset, true)
    .then((loaded) => {
      if (disposed || unavailable) {
        loaded.dispose();
        return;
      }
      model = loaded;
      model.pose("Idle", 0.15);
      wave = playWave(model);
      art.scene.add(model.root);
      if (playHost) tongue = landingTongue(model);
      resize();
    })
    .catch(() => {
      if (!disposed) fail();
    });

  return () => {
    disposed = true;
    observer.disconnect();
    frames.dispose();
    canvas.removeEventListener("webglcontextlost", fail);
    play?.dispose();
    tongue?.dispose();
    model?.dispose();
    art.dispose();
    renderer.dispose();
  };
}
