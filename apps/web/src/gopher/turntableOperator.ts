/** The clockwork attendant is a separate world-fixed mascot, not a selectable costume. */
import { playCue } from "../audio/gameAudio";
import {
  Box3,
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Raycaster,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  type Camera,
  type Material,
} from "three";
import { leverDetentMs, leverPullAmount, leverReturnMs } from "./turntableOperatorMotion";

const brass = new MeshStandardMaterial({
  color: 0xdfa954,
  metalness: 0.44,
  roughness: 0.4,
});
const dark = new MeshStandardMaterial({
  color: 0x202a32,
  metalness: 0.39,
  roughness: 0.6,
});
const jade = new MeshStandardMaterial({
  color: 0x267a74,
  metalness: 0.31,
  roughness: 0.46,
});
const leather = new MeshStandardMaterial({
  color: 0x79513b,
  metalness: 0.1,
  roughness: 0.65,
});
const enamel = new MeshStandardMaterial({
  color: 0xf8db9b,
  emissive: 0xe56c29,
  emissiveIntensity: 0.14,
  roughness: 0.52,
});
const lamp = new MeshStandardMaterial({
  color: 0xf3b044,
  emissive: 0xff6512,
  emissiveIntensity: 0.6,
  roughness: 0.45,
});

function ball(
  parent: Group,
  paint: Material,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
): Mesh {
  const part = new Mesh(new SphereGeometry(1, 18, 12), paint);
  part.position.set(x, y, z);
  part.scale.set(sx, sy, sz);
  parent.add(part);
  return part;
}

function drum(
  parent: Group,
  paint: Material,
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
): Mesh {
  const part = new Mesh(new CylinderGeometry(radius, radius, height, 28), paint);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

function dial(parent: Group, x: number, y: number, z: number, radius: number): void {
  const ring = new Mesh(new TorusGeometry(radius, 0.012, 9, 28), brass);
  ring.position.set(x, y, z);
  parent.add(ring);
}

function sign(parent: Group): void {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 100;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.fillStyle = "#12242a";
  context.fillRect(0, 0, 256, 100);
  context.strokeStyle = "#dcae58";
  context.lineWidth = 6;
  context.strokeRect(5, 5, 246, 90);
  context.font = "bold 58px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#ffe1a0";
  context.fillText("SPIN", 128, 54);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const plaque = new Mesh(
    new PlaneGeometry(0.46, 0.18),
    new MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  plaque.position.set(-0.16, 0.205, 0.425);
  parent.add(plaque);
}

function consoleStand(root: Group): Group {
  drum(root, dark, 0, -0.203, 0.06, 0.57, 0.21);
  drum(root, brass, 0, -0.111, 0.06, 0.555, 0.031);
  drum(root, jade, 0, -0.073, 0.06, 0.54, 0.052);
  const housing = new Mesh(new BoxGeometry(0.49, 0.3, 0.31), jade);
  housing.position.set(-0.16, 0.157, 0.265);
  root.add(housing);
  for (const x of [-0.37, 0.05]) {
    ball(root, brass, x, 0.31, 0.36, 0.023, 0.018, 0.025);
  }
  sign(root);
  const lever = new Group();
  lever.position.set(-0.16, 0.31, 0.21);
  root.add(lever);
  drum(lever, dark, 0, 0, 0, 0.092, 0.043);
  drum(lever, brass, 0, 0.222, 0, 0.033, 0.46);
  ball(lever, lamp, 0, 0.46, 0, 0.087, 0.073, 0.076);
  return lever;
}

function face(root: Group): Group {
  const head = new Group();
  head.position.set(0.19, 0.73, -0.05);
  root.add(head);
  ball(head, leather, 0, 0.092, 0, 0.225, 0.21, 0.178);
  for (const side of [-1, 1]) {
    ball(head, brass, side * 0.165, 0.249, -0.023, 0.066, 0.078, 0.047);
    ball(head, leather, side * 0.165, 0.254, 0.009, 0.037, 0.045, 0.024);
    ball(head, dark, side * 0.08, 0.123, 0.153, 0.074, 0.067, 0.03);
    dial(head, side * 0.08, 0.125, 0.183, 0.064);
    ball(head, enamel, side * 0.08, 0.126, 0.184, 0.035, 0.038, 0.015);
    ball(head, dark, side * 0.081, 0.128, 0.195, 0.014, 0.021, 0.009);
  }
  ball(head, enamel, 0, 0.019, 0.154, 0.106, 0.062, 0.047);
  ball(head, dark, 0, 0.046, 0.191, 0.042, 0.036, 0.029);
  ball(head, jade, 0, 0.25, -0.008, 0.204, 0.082, 0.162);
  ball(head, brass, 0, 0.213, 0.074, 0.208, 0.024, 0.14);
  ball(head, lamp, 0, 0.256, 0.144, 0.043, 0.034, 0.026);
  return head;
}

function body(root: Group): void {
  ball(root, jade, 0.19, 0.34, -0.09, 0.228, 0.263, 0.182);
  ball(root, brass, 0.19, 0.38, 0.058, 0.126, 0.143, 0.035);
  dial(root, 0.19, 0.4, 0.092, 0.067);
  ball(root, enamel, 0.183, 0.402, 0.089, 0.052, 0.052, 0.01);
  for (const x of [0.059, 0.321]) {
    ball(root, leather, x, 0.045, 0.011, 0.083, 0.123, 0.103);
    ball(root, brass, x, 0.026, 0.075, 0.09, 0.069, 0.103);
  }
  const spare = ball(root, leather, 0.403, 0.414, -0.04, 0.083, 0.15, 0.083);
  spare.rotation.z = -0.3;
  ball(root, brass, 0.435, 0.316, 0.015, 0.073, 0.077, 0.078);
}

const up = new Vector3(0, 1, 0);
function span(segment: Mesh, start: Vector3, end: Vector3, direction: Vector3): void {
  direction.subVectors(end, start);
  segment.position.copy(start).addScaledVector(direction, 0.5);
  segment.scale.y = direction.length();
  segment.quaternion.setFromUnitVectors(up, direction.normalize());
}

function buildPuppet() {
  const root = new Group();
  root.position.set(4.53, 0, 0.57);
  const lever = consoleStand(root);
  body(root);
  const head = face(root);
  const upper = drum(root, leather, 0, 0, 0, 0.053, 1);
  const lower = drum(root, brass, 0, 0, 0, 0.055, 1);
  const hand = ball(root, enamel, 0, 0, 0, 0.056, 0.05, 0.053);
  const shoulder = new Vector3(0.035, 0.515, 0.025);
  const elbow = new Vector3();
  const direction = new Vector3();
  function pose(pull: number): void {
    const angle = 0.27 - pull * 1.02;
    lever.rotation.z = angle;
    hand.position
      .copy(lever.position)
      .add(new Vector3(-Math.sin(angle) * 0.43, Math.cos(angle) * 0.43, 0.045));
    elbow.copy(shoulder).lerp(hand.position, 0.56);
    elbow.z += 0.11;
    elbow.y -= 0.085;
    span(upper, shoulder, elbow, direction);
    span(lower, elbow, hand.position, direction);
    head.rotation.z = 0.08 + pull * 0.22;
    head.rotation.y = -0.14 - pull * 0.25;
    head.position.y = 0.73 - pull * 0.063;
  }
  pose(0);
  return { root, pose };
}

export function buildTurntableOperator(onSpin: () => void) {
  const { root, pose } = buildPuppet();
  const ray = new Raycaster();
  const pointer = new Vector2();
  const hit = new Vector3();
  const bounds = new Box3(new Vector3(4.08, -0.19, 0.22), new Vector3(5.19, 1.14, 1.09));
  let start: number | undefined;
  let fired = false;
  return {
    root,
    hit(camera: Camera, canvas: HTMLCanvasElement, x: number, y: number): boolean {
      const rect = canvas.getBoundingClientRect();
      pointer.set(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2);
      ray.setFromCamera(pointer, camera);
      return ray.ray.intersectBox(bounds, hit) !== null;
    },
    pull(now: number, reduced: boolean): void {
      if (start !== undefined) return;
      if (reduced) {
        onSpin();
        return;
      }
      start = now;
      fired = false;
    },
    animate(now: number): boolean {
      if (start === undefined) return false;
      const elapsed = now - start;
      pose(leverPullAmount(elapsed));
      if (!fired && elapsed >= leverDetentMs) {
        fired = true;
        playCue("shuffle_lever", { gain: 0.4 });
        onSpin();
      }
      if (elapsed >= leverReturnMs) start = undefined;
      return true;
    },
  };
}
