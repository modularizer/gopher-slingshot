/** Branch-only Moon Loam promo, directed on the actual lobby turntable and production character. */
import type { Group, PerspectiveCamera } from "three";
import {
  ACESFilmicToneMapping,
  AmbientLight,
  CanvasTexture,
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from "three";
import { disposeTurntableArt } from "../../gopher/disposeTurntableArt";
import { loadGopher, type GopherModel } from "../../gopher/gopherModel";
import { buildTurntable } from "../../gopher/turntableArt";
import { moonLoamShoe } from "./moonLoamShoe";
import { sneakerPose, sneakerSeconds, sneakerStep } from "./slideChoreography";

type Stage = ReturnType<typeof buildTurntable>;
const sole = new Vector3();
const across = new Vector3(0, 0, 1);
const down = new Vector3(1, 0, 0);
const rotation = new Quaternion();
const focus = new Vector3();
const aim = new Vector3();
const cameraOffset = new Vector3();
const clamp = (x: number): number => Math.min(1, Math.max(0, x));

function ease(t: number): number {
  const k = clamp(t);
  return k * k * (3 - 2 * k);
}

function bone(root: Object3D, name: string): Object3D {
  const entry = root.getObjectByName(name) ?? root.getObjectByName(name.replaceAll(".", ""));
  if (!entry) throw new Error("Moon Loam rig is missing " + name);
  return entry;
}

function extras(stage: Stage): void {
  // Temporarily clear the front two wardrobe bays for the demonstration lane.
  for (const i of [0, 1, 2, 3]) {
    const slot = stage.slots[i];
    if (slot) slot.visible = false;
  }
  const soft = new DirectionalLight(0xffe2bc, 1.13);
  soft.position.set(2.4, 3.8, 8.3);
  const bounce = new DirectionalLight(0x9caaff, 1.6);
  bounce.position.set(-4, 1.2, 6);
  stage.scene.add(soft, bounce, new AmbientLight(0x506099, 0.18));
}

function contactShadow(): Mesh {
  const paper = document.createElement("canvas");
  paper.width = paper.height = 64;
  const ctx = paper.getContext("2d");
  if (!ctx) throw Error("Shadow needs Canvas 2D");
  const fade = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  fade.addColorStop(0, "rgba(8,9,19,.69)");
  fade.addColorStop(0.49, "rgba(8,9,19,.42)");
  fade.addColorStop(1, "rgba(8,9,19,0)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 64, 64);
  const map = new CanvasTexture(paper);
  map.colorSpace = SRGBColorSpace;
  const plane = new Mesh(
    new PlaneGeometry(0.91, 0.54),
    new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  );
  plane.rotation.x = -Math.PI / 2;
  return plane;
}

function feet(gopher: GopherModel) {
  const rigScale = gopher.root.children[0]?.scale.x ?? 1;
  gopher.root.traverse((node) => {
    if (
      /Fused[_ ]foot[_ ]fur|Low[_ ]warm[_ ]rear[_ ]claw|Painted[_ ]cinnamon[_ ]and[_ ]cream[_ ]coat/.test(
        node.name,
      )
    )
      node.visible = false;
  });
  return ([-1, 1] as const).map((side) => {
    const foot = bone(gopher.root, side < 0 ? "Leg.L" : "Leg.R");
    const shoe = moonLoamShoe(side);
    gopher.root.add(shoe);
    const original = new Vector3();
    return {
      shoe,
      apply(t: number): void {
        const step = sneakerStep(t, side);
        original.copy(foot.position);
        foot.position.x += step.x / rigScale;
        foot.position.y += step.y / rigScale;
        foot.position.z += step.z / rigScale;
        foot.getWorldPosition(sole);
        gopher.root.worldToLocal(sole);
        shoe.position.set(sole.x, 0.001 + step.y, sole.z + 0.024);
        shoe.rotation.set(step.pitch, side * 0.11, side * 0.015);
        foot.position.copy(original);
        // The foot mesh is replaced by the shoe; the skin on the hips stays authored.
      },
    };
  });
}

function faceAndArms(gopher: GopherModel) {
  const left = bone(gopher.root, "UpperArm.L");
  const right = bone(gopher.root, "UpperArm.R");
  const head = bone(gopher.root, "Head");
  const jaw = bone(gopher.root, "Jaw");
  const originals = [left, right, head, jaw].map((part) => ({
    part,
    rest: part.quaternion.clone(),
  }));
  let modified = false;
  return (t: number, frame: ReturnType<typeof sneakerPose>): void => {
    if (modified) {
      for (const { part, rest } of originals) part.quaternion.copy(rest);
    }
    const proud = ease((t - 1.16) / 1.08) * (1 - ease((t - 2.58) / 0.48));
    const blink = Math.sin(Math.PI * ease((t - 6.82) / 0.26));
    if (proud > 0.025)
      gopher.pose("Cheer", 0.14 + 0.36 * proud, {
        clip: "Idle",
        progress: 0.16,
        weight: 1 - proud,
      });
    else
      gopher.pose("Idle", 0.13 + 0.02 * Math.sin(t * 2.8), undefined, t > 6.82 ? blink : undefined);
    for (const { part, rest } of originals) rest.copy(part.quaternion);
    const flutter = Math.sin(t * 23) * frame.panic * 0.22;
    left.quaternion.premultiply(rotation.setFromAxisAngle(across, -0.92 * frame.panic + flutter));
    right.quaternion.premultiply(rotation.setFromAxisAngle(across, 0.92 * frame.panic + flutter));
    head.quaternion.premultiply(
      rotation.setFromAxisAngle(down, frame.ashamed * 0.23 - frame.panic * 0.2),
    );
    jaw.quaternion.premultiply(rotation.setFromAxisAngle(down, frame.panic * 0.24));
    if (frame.ashamed > 0) gopher.expressSulk(frame.ashamed * 0.75);
    modified = true;
  };
}

function shoot(
  camera: PerspectiveCamera,
  time: number,
  actor: Group,
  frame: ReturnType<typeof sneakerPose>,
): void {
  const narrow = Math.min(1, camera.aspect / 1.24);
  focus.copy(actor.position);
  if (time < 1.41) {
    const glide = ease(time / 1.41);
    aim.copy(focus).add(new Vector3(0.042, 0.13 + 0.08 * glide, 0.128));
    cameraOffset.set(0.66 - glide * 0.37, 0.24 + glide * 0.16, 0.52 + glide * 0.32);
    camera.fov = 35;
  } else if (time < 6.13) {
    const settle = ease((time - 1.41) / 1.03);
    const follow = ease((time - 3.13) / 2.62);
    const center = frame.x * (0.88 + 0.06 * (1 - narrow));
    aim.set(center + 0.12 * (1 - narrow), 0.51 - 0.055 * follow, focus.z - 0.016);
    cameraOffset.set(
      0.365 - 0.95 * follow,
      0.46 + 0.095 * follow,
      (1.63 + 0.64 * settle + 0.41 * follow) / narrow,
    );
    camera.fov = 40;
  } else {
    const glide = ease((time - 6.13) / 2.1);
    aim.copy(focus).add(new Vector3(-0.014, 0.46, 0.008));
    cameraOffset.set(0.57 - 0.135 * glide, 0.37 - 0.12 * glide, (2.09 - 0.22 * glide) / narrow);
    camera.fov = 38;
  }
  camera.position.copy(aim).add(cameraOffset);
  camera.lookAt(aim);
  camera.updateProjectionMatrix();
}

export async function mountSneakerCameo(canvas: HTMLCanvasElement) {
  const gopher = await loadGopher("classic", undefined, true);
  const stage = buildTurntable(20);
  extras(stage);
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  const contact = contactShadow();
  const skates = feet(gopher);
  const perform = faceAndArms(gopher);
  const camera = stage.camera;
  stage.scene.add(gopher.root, contact);

  function draw(seconds: number): void {
    const time = Math.max(0, Math.min(sneakerSeconds, seconds));
    const frame = sneakerPose(time);
    gopher.root.position.set(frame.x, frame.y, frame.z);
    gopher.root.rotation.set(0, frame.yaw, frame.lean, "YXZ");
    perform(time, frame);
    gopher.root.updateMatrixWorld(true);
    for (const skate of skates) skate.apply(time);
    contact.position.set(frame.x, time >= 6.15 ? -0.313 : 0.023, frame.z + 0.07);
    const size = renderer.domElement;
    camera.aspect = size.width / Math.max(1, size.height);
    renderer.setViewport(0, 0, size.width, size.height);
    shoot(camera, time, gopher.root, frame);
    renderer.render(stage.scene, camera);
  }

  return {
    duration: sneakerSeconds,
    draw,
    dispose(): void {
      for (const skate of skates) {
        skate.shoe.removeFromParent();
        disposeTurntableArt(skate.shoe);
      }
      gopher.root.removeFromParent();
      gopher.dispose();
      disposeTurntableArt(stage.scene);
      renderer.dispose();
    },
  };
}
