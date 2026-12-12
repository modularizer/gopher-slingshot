/** Play the local inspection cutaway on the existing 3D park rig. */
import { PerspectiveCamera, Scene, Vector3 } from "three";
import { playCue, warmAudio } from "../audio/gameAudio";
import { apexActing } from "../sponsors/apex/apexActing";
import { disposeTurntableArt } from "./disposeTurntableArt";
import type { GopherModel } from "./gopherModel";
import { gooseCrashAftershock, springCatchAt, springLaunchAt } from "./gooseCrashAftershock";
import { gooseInspectorArt } from "./gooseInspectorArt";
import { inspectedLauncher } from "./gooseInspectorBreak";
import {
  gooseDuration,
  gooseFailSign,
  gooseInspectorMotion,
  gooseReducedDuration,
  gooseSnap,
} from "./gooseInspectorMotion";
import type { LaunchSceneId } from "./launchScenes";
import { releaseRenderer } from "./releaseRenderer";
import { createStageRenderer, fitRenderBuffer } from "./renderBudget";
import { debris, prepareStage } from "./stageEnvironment";
import { replayStageAsset } from "./stageAssets";

type Beat = ReturnType<typeof gooseInspectorMotion>;
type Set = ReturnType<typeof gooseInspectorArt>;

function poseGoose(art: Set, beat: Beat, t: number): void {
  const { goose, placard } = art;
  const stride = beat.step;
  goose.root.position.set(
    1.16 + beat.retreat * 0.72 - beat.recover * 0.48 - 0.38 * beat.suspicion + 0.15 * beat.bonk,
    -0.02 + Math.abs(stride) * 0.065 + 0.13 * beat.bonk,
    0.41 + 0.21 * beat.recover,
  );
  goose.root.rotation.y = -0.94 + beat.cameraLook * 0.94;
  goose.goose.rotation.z = stride * 0.085 - beat.retreat * (1 - beat.recover) * 0.26;
  goose.left.rotation.x = -stride * 0.63;
  goose.right.rotation.x = stride * 0.63;
  goose.neck.rotation.x =
    -beat.retreat * (1 - beat.recover) * 0.29 +
    beat.honk * 0.11 +
    0.37 * beat.suspicion -
    0.38 * beat.followSpring +
    0.25 * beat.bonk;
  goose.neck.rotation.z = beat.stamp * 0.12 + beat.honk * -0.08 + 0.25 * beat.bonk;
  goose.jaw.rotation.x = beat.honk * 0.69;
  goose.wings.forEach((wing, i) => {
    const side = i ? 1 : -1;
    const panic = beat.retreat * (1 - beat.recover);
    wing.rotation.z =
      side * (-panic * (0.63 + 0.33 * Math.sin(t * 27)) - (beat.honk + beat.bonk) * 0.21);
  });
  placard.sign.position.set(0.08 + beat.stamp * 0.1, 0.59 + beat.stamp * 0.25, 0.5);
  placard.sign.rotation.set(-0.15, 0.56 - beat.cameraLook * 0.5, -0.16 + beat.stamp * 0.19);
  placard.change(t >= gooseFailSign);
  placard.sign.visible = t >= gooseFailSign;
}

function actorPose(model: GopherModel) {
  const gaze = apexActing(model.root);
  const target = new Vector3();
  return (beat: Beat, t: number) => {
    const { root } = model;
    const fall = Math.max(0, Math.min(1, (t - gooseSnap) / 1.08));
    const lift = Math.sin(fall * Math.PI) * 0.93;
    const stand = beat.recover;
    root.position.set(
      -0.16 - 1.48 * fall + stand * 0.48 + 0.37 * beat.suspicion - 0.22 * beat.followSpring,
      (0.15 * beat.pull * (1 - fall) + lift) * (1 - stand) + 0.018,
      0.23 + beat.pull * 0.5 * (1 - fall) + fall * 0.24,
    );
    root.rotation.set(
      -0.22 * (1 - fall) + Math.sin(fall * Math.PI) * 0.44,
      0.38 - stand * 0.36,
      Math.sin(fall * Math.PI) * -1.25 + fall * (1.2 - stand * 1.17),
    );
    const tossing = fall > 0 && fall < 1;
    const drawing = fall === 0;
    model.pose(
      tossing ? "Tumble" : drawing ? "PullBack" : "Idle",
      tossing ? fall * 0.83 : drawing ? beat.pull * 0.74 : 0.18 + Math.sin(t * 4) * 0.09,
      undefined,
      undefined,
      drawing ? 0.68 : 0,
    );
    if (drawing) gaze.look(target.set(1.15, 1.19, 0.35), 0.25);
    else if (stand) {
      gaze.look(
        target.set(
          1.25 - beat.cameraLook * 0.5 - beat.suspicion,
          1.17 + beat.followSpring * 1.24 - beat.suspicion * 0.29,
          0.6 + beat.cameraLook * 3,
        ),
        stand * 0.75,
      );
      model.expressSulk(stand * (1 - beat.cameraLook * 0.37) * 0.54);
      gaze.mouth(beat.honk * 0.09 + beat.bonk * 0.2);
      gaze.right(target.set(-0.77, 0.8, 0.91), beat.bonk * 0.75);
    }
  };
}

function shootingCamera(camera: PerspectiveCamera, beat: Beat, t: number): void {
  const recoil = beat.retreat * (1 - beat.recover);
  camera.position.set(
    0.56 - beat.cameraLook * 0.22 - recoil * 0.55,
    1.3 + recoil * (0.21 + Math.sin(t * 44) * 0.16) - beat.cameraLook * 0.1,
    5.2 + recoil * 0.32 - beat.cameraLook * 0.35 + beat.followSpring * 0.38,
  );
  camera.lookAt(
    0.46 - beat.retreat * 0.44 + beat.cameraLook * 0.18,
    0.78 - beat.recover * 0.09 + beat.followSpring * 0.75,
    0.15,
  );
  camera.fov = Math.max(34, Math.min(53, 34 / Math.max(0.57, camera.aspect)));
  camera.updateProjectionMatrix();
}

export interface InspectorSceneOptions {
  launcherId?: string | undefined;
  scenery?: LaunchSceneId | undefined;
  power?: number | undefined;
  elevation?: number | undefined;
}

export function playGooseInspector(
  canvas: HTMLCanvasElement,
  model: GopherModel,
  options: InspectorSceneOptions,
  onFinish: () => void,
): () => void {
  const renderer = createStageRenderer(canvas);
  renderer.toneMappingExposure = 1.24;
  const scene = new Scene();
  const environment = prepareStage(scene, false, options.scenery, replayStageAsset);
  const stage = gooseInspectorArt();
  const launcher = inspectedLauncher(options.launcherId ?? "region");
  const camera = new PerspectiveCamera(38, 1, 0.06, 42);
  const actor = actorPose(model);
  scene.add(stage.root, model.root, launcher.rig.root, launcher.wreckage);
  const scatter = debris(stage.root);
  const aftershock = gooseCrashAftershock(stage.root);
  const fracture = new Vector3(0, 0.89, 0.03);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let started = 0;
  let frame = 0;
  let stillTimer = 0;
  let previous = -1;
  const cues = [
    { key: "draw", at: 0.14, gain: 0.32 },
    { key: "goose_snap", at: gooseSnap, gain: 0.76 },
    { key: "goose_wreck", at: 1.86, gain: 0.58 },
    { key: "goose_spring", at: springLaunchAt, gain: 0.54 },
    { key: "goose_hardhat", at: springCatchAt, gain: 0.61 },
    { key: "goose_honk", at: 7.72, gain: 0.57 },
  ] as const;

  function paint(t: number): void {
    const beat = gooseInspectorMotion(t);
    const pull = Math.min(1, Math.max(0.17, (options.power ?? 0.83) * beat.pull + 0.08));
    const elevation = Math.max(-12, Math.min(30, options.elevation ?? 14));
    launcher.draw(pull, beat.release, beat.crash, elevation);
    poseGoose(stage, beat, t);
    actor(beat, t);
    aftershock.pose(t, stage.goose.neck);
    scatter(beat.crash, fracture, reduced);
    shootingCamera(camera, beat, t);
    renderer.render(scene, camera);
    canvas.dataset.inspectionBeat =
      t >= gooseFailSign ? "failed" : t >= gooseSnap ? "snapped" : "firing";
  }

  function playCues(t: number): void {
    for (const { key, at, gain } of cues) {
      if (previous < at && t >= at) playCue(key, { gain });
    }
  }

  function draw(now: number): void {
    const t = Math.min(gooseDuration, (now - started) / 1000);
    if (!reduced) playCues(t);
    paint(reduced ? gooseFailSign + 0.91 : t);
    previous = t;
    if (t >= gooseDuration) onFinish();
    else frame = requestAnimationFrame(draw);
  }

  function size(): void {
    fitRenderBuffer(renderer, canvas, false);
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    if (previous >= 0) paint(reduced ? gooseFailSign + 0.91 : previous);
  }
  const observer = new ResizeObserver(size);
  observer.observe(canvas);
  canvas.addEventListener("webglcontextlost", onFinish, { once: true });
  size();
  if (reduced) {
    previous = gooseFailSign + 0.91;
    paint(previous);
    stillTimer = window.setTimeout(onFinish, gooseReducedDuration * 1_000);
  } else {
    warmAudio(cues.map(({ key }) => key));
    // Shader compilation can block the first paint; start the film only after that draw.
    paint(0);
    started = performance.now();
    frame = requestAnimationFrame(draw);
  }
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(stillTimer);
    observer.disconnect();
    canvas.removeEventListener("webglcontextlost", onFinish);
    launcher.dispose();
    stage.placard.dispose();
    stage.goose.shadow();
    disposeTurntableArt(stage.root);
    environment.dispose();
    releaseRenderer(renderer, canvas);
  };
}
