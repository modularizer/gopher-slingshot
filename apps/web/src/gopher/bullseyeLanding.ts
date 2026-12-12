/** Stage an animated 3D marching band in the actual scored shot's landing scene. */
import {
  Bone,
  type Object3D as SceneNode,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Vector3,
  type Scene,
  type BufferGeometry,
  type Material,
} from "three";
import { bullseyeMissLine, claimBullseye, type BullseyeGag } from "../bullseyeGag";
import { entranceCue } from "../audio/gameAudio";
import { cinemaRandom, fade } from "./cinematicFlight";
import { contactShadow } from "./dioramaFloor";
import { loadGopher, type GopherModel } from "./gopherModel";
import { replayStageAsset } from "./stageAssets";
import { paradeProps } from "./bullseyeParadeProps";
import { paradeFrame, paradeLandingSeconds, paradeScratchAt } from "./bullseyeLandingTiming";

const cast = ["classic", "engineer", "pilot"] as const;

function isBone(node: SceneNode): node is Bone {
  return node instanceof Bone;
}

function marchingBones(root: Group) {
  const limbs: Array<{ bone: Bone; side: number; arm: boolean }> = [];
  root.traverse((bone) => {
    if (!isBone(bone) || !/^(Leg|UpperArm)\.[LR]$/.test(bone.name)) return;
    limbs.push({
      bone,
      side: bone.name.endsWith("L") ? 1 : -1,
      arm: bone.name.startsWith("Upper"),
    });
  });
  return limbs;
}

function stageCast(models: GopherModel[], props: ReturnType<typeof paradeProps>, stage: Group) {
  return models.map((model, index) => {
    const holder = new Group();
    const shadow = new Group();
    const disposeShadow = contactShadow(shadow);
    shadow.scale.setScalar(0.47);
    holder.add(shadow, model.root);
    stage.add(holder);
    const prop = index === 0 ? props.flag() : index === 1 ? props.drum() : props.trumpet();
    prop.position.set(index === 0 ? 0.22 : 0, index === 2 ? 0.63 : 0.39, 0.27);
    model.root.add(prop);
    return { model, holder, prop, shadow, disposeShadow, bones: marchingBones(model.root), index };
  });
}

const entrances = [
  { lane: -1.2, dry: -3.45, wet: -2.1, exit: -1 },
  { lane: -0.13, dry: -2.88, wet: -1.8, exit: -1 },
  { lane: 1.02, dry: -2.31, wet: -1.5, exit: 1 },
] as const;

function paradeMovement(index: number, t: number, ocean: boolean) {
  const entry = entrances[index] ?? entrances[0];
  const arrival = fade(index * 0.18, 2.25 + index * 0.19, t);
  const scratch = t - paradeScratchAt;
  const scatter = fade(0.78 + index * 0.25, 3.42 + index * 0.25, scratch);
  const startX = ocean ? entry.wet : entry.dry;
  const endX = (ocean ? 2.1 : 3.8) * entry.exit;
  const sulk = fade(0.19, 0.7, scratch) * (1 - scatter * 0.42);
  const beat = t * 12.2 - index * 1.15;
  const gait =
    (1 - 0.73 * arrival) * (1 - fade(-0.02, 0.16, scratch)) + Math.sin(scatter * Math.PI) * 0.6;
  const halt = fade(0, 0.09, scratch) * (1 - fade(0.1, 0.36, scratch));
  const x = startX + (entry.lane - startX) * arrival + (endX - entry.lane) * scatter;
  return { arrival, scratch, scatter, sulk, beat, gait, halt, x };
}

function swayProp(prop: Group, index: number, t: number, sulk: number, beat: number) {
  prop.rotation.x = (index === 2 ? 0.07 * Math.sin(beat) : 0) + sulk * 0.48;
  prop.rotation.z =
    index === 0 ? 0.12 * Math.sin(t * 7) + sulk * 0.94 : sulk * (index === 1 ? -0.24 : 0.19);
}

function animateMember(member: ReturnType<typeof stageCast>[number], t: number, ocean: boolean) {
  const { holder, model, prop, index, bones } = member;
  const { arrival, scratch, scatter, sulk, beat, gait, halt, x } = paradeMovement(index, t, ocean);
  holder.position.set(x, 0, 1.12 - index * 0.23 + (index === 2 ? 0.7 : -0.38) * scatter);
  holder.visible = scatter < 0.99 && t > index * 0.18;
  model.root.rotation.set(
    sulk * 0.21 - halt * 0.18,
    (1 - arrival) * 0.66 + scatter * (index === 2 ? 1.3 : -1.5),
    0.035 * Math.sin(beat) * gait,
  );
  model.root.position.y = Math.abs(Math.sin(beat)) * gait * 0.105 + halt * 0.065;
  model.pose(
    index === 0 && scratch < 0 && arrival > 0.96 ? "Wave" : "Idle",
    (t * 0.74 + index * 0.21) % 1,
  );
  for (const { bone, side, arm } of bones)
    bone.rotateX(Math.sin(beat) * side * gait * (arm ? 0.28 : 0.55));
  model.expressSulk(sulk);
  swayProp(prop, index, t, sulk, beat);
}

function confetti(root: Group) {
  const random = cinemaRandom(90318);
  const colors = [0xfcc257, 0xf95d61, 0x46b893, 0xffedcc, 0x5bc3d8];
  const geom = new PlaneGeometry(0.054, 0.037);
  const all = colors.map((color, band) => {
    const mesh = new InstancedMesh(
      geom,
      new MeshStandardMaterial({ color, side: DoubleSide, roughness: 0.65 }),
      18,
    );
    mesh.frustumCulled = false;
    root.add(mesh);
    return {
      mesh,
      flakes: Array.from({ length: mesh.count }, (_, i) => ({
        start: 1.52 + (i % 3) * 0.68 + random() * 1.35,
        x: (band % 2 ? -1 : 1) * (1.45 + random() * 0.7),
        dx: (random() - 0.5) * 1.55,
        z: random() * 1.7 - 0.9,
        roll: random() * 6,
      })),
    };
  });
  const stamp = new Object3D();
  return {
    update(t: number) {
      for (const { mesh, flakes } of all) {
        flakes.forEach((f, i) => {
          const d = t - f.start;
          const y = 0.62 + 3.55 * d - 2.5 * d * d;
          stamp.position.set(f.x + f.dx * d, y, f.z + d * 0.21);
          stamp.rotation.set(d * 4 + f.roll, d * 2.4, d * 3);
          stamp.scale.setScalar(d >= 0 && y > 0.03 ? 1 : 0);
          stamp.updateMatrix();
          mesh.setMatrixAt(i, stamp.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      geom.dispose();
      for (const { mesh } of all) {
        mesh.material.dispose();
        mesh.dispose();
      }
    },
  };
}

function paradeCamera(stage: Group) {
  const shot = new PerspectiveCamera();
  const aim = new Vector3();
  return (camera: PerspectiveCamera, t: number) => {
    const blend = fade(0, 0.82, t) * (1 - fade(9.08, paradeLandingSeconds, t));
    const wide = camera.aspect < 1;
    const retreat = fade(0.4, 3.35, t);
    shot.position
      .copy(stage.position)
      .add(aim.set(0.28 - retreat * 0.82, 1.58 + retreat * 0.44, wide ? 6.5 : 5.35));
    shot.lookAt(aim.copy(stage.position).add(new Vector3(0, 0.91, 0.3)));
    camera.position.lerp(shot.position, blend);
    camera.quaternion.slerp(shot.quaternion, blend);
    camera.fov += ((wide ? 47 : 42) - camera.fov) * blend;
    camera.updateProjectionMatrix();
  };
}

function isParadeMesh(node: SceneNode): node is Mesh<BufferGeometry, Material> {
  return node instanceof Mesh;
}

function beginParade(
  scene: Scene,
  anchor: Vector3,
  models: GopherModel[],
  miss: string,
  ocean: boolean,
) {
  const root = new Group();
  root.name = "Bullseye parade at landing";
  root.position.copy(anchor);
  const floor = anchor.y - (ocean ? 0.045 : 0.17);
  root.position.y = floor;
  const props = paradeProps();
  const board = props.sign(miss);
  board.root.position.set(0.3, 0, -0.72);
  root.add(board.root);
  props.target(root, ocean);
  const actors = stageCast(models, props, root);
  const paper = confetti(root);
  const frameCamera = paradeCamera(root);
  scene.add(root);
  let stop = entranceCue("bullseye_parade", 0.81);
  let cancelled = false;
  return {
    update(camera: PerspectiveCamera, t: number) {
      root.visible = t < paradeLandingSeconds;
      const scratch = t - paradeScratchAt;
      if (scratch >= 0 && !cancelled) {
        stop();
        stop = entranceCue("bullseye_cancel", 0.89);
        cancelled = true;
      }
      board.root.scale.setScalar(Math.max(0.001, fade(0.25, 1.36, t)));
      board.panel.rotation.y = Math.PI * fade(0.05, 0.74, scratch);
      board.panel.rotation.z = -fade(0.19, 1.0, scratch) * 0.075;
      board.root.position.y = -fade(8.95, 10.02, t) * 1.98;
      if (ocean) root.position.y = floor + Math.sin(t * 2) * 0.065;
      for (const actor of actors) animateMember(actor, t, ocean);
      paper.update(t);
      frameCamera(camera, t);
    },
    hide() {
      root.visible = false;
    },
    dispose() {
      stop();
      root.removeFromParent();
      paper.dispose();
      for (const actor of actors) {
        actor.disposeShadow();
        actor.shadow.traverse((node) => {
          if (isParadeMesh(node)) {
            node.geometry.dispose();
            if (!Array.isArray(node.material)) node.material.dispose();
          }
        });
      }
      props.dispose();
    },
  };
}

/** Start fetching only in the eligible replay. Never stall a landing for costumes. */
export function planBullseyeLanding(
  scene: Scene,
  anchor: Vector3,
  at: number,
  gag: BullseyeGag,
  ocean: boolean,
) {
  let models: GopherModel[] | undefined;
  let closed = false;
  let decided = false;
  let show: ReturnType<typeof beginParade> | undefined;
  void Promise.allSettled(cast.map((id) => loadGopher(id, replayStageAsset, true))).then(
    (outcomes) => {
      const ready = outcomes.flatMap((entry) =>
        entry.status === "fulfilled" ? [entry.value] : [],
      );
      if (closed || decided || ready.length !== cast.length) {
        for (const model of ready) model.dispose();
        return;
      }
      models = ready;
    },
  );
  const duration = () => (!decided || show ? paradeLandingSeconds : 0);
  return {
    get extraSeconds() {
      return duration();
    },
    time(seconds: number, panoramaPainted: boolean) {
      if (!decided && seconds >= at) {
        decided = true;
        if (models && panoramaPainted && !document.hidden && claimBullseye(gag.key))
          show = beginParade(scene, anchor, models, bullseyeMissLine(gag.missMeters), ocean);
      }
      return paradeFrame(seconds, at, duration());
    },
    update(camera: PerspectiveCamera, frame: ReturnType<typeof paradeFrame>) {
      if (!show) return;
      if (frame.playing) show.update(camera, frame.age);
      else show.hide();
    },
    dispose() {
      closed = true;
      show?.dispose();
      for (const model of models ?? []) model.dispose();
    },
  };
}
