/** Stage time-local mint tin action in the real land dig scene, not a product cutaway. */
import { PerspectiveCamera, Quaternion, Vector3 } from "three";
import type { GopherModel } from "../../gopher/gopherModel";
import { createMintTin } from "./mintTin";
import {
  mintBouncesSeconds,
  mintContactSeconds,
  mintEase,
  mintEndSeconds,
  mintEntrySeconds,
  mintFlickSeconds,
  mintSettlesSeconds,
} from "./mintTiming";

const settledX = 0.9;
const settledZ = 0.23;

function movement(p: number): number {
  return Math.sin(Math.PI * Math.max(0, Math.min(1, p)));
}

function adjustCamera(
  anchor: Vector3,
  elapsed: number,
  camera: PerspectiveCamera,
  look: PerspectiveCamera,
): void {
  const blend = mintEase(0.06, 0.6, elapsed) * (1 - mintEase(1.83, mintEndSeconds, elapsed));
  if (blend <= 0) return;
  const distance = Math.max(2.95, 2.65 / Math.max(0.45, camera.aspect));
  look.position.set(-1.12, 1.21, distance).add(anchor);
  look.lookAt(anchor.x + 0.36, anchor.y + 0.4, anchor.z + 0.1);
  camera.position.lerp(look.position, blend);
  camera.quaternion.slerp(look.quaternion, blend);
}

function tinToss(tin: ReturnType<typeof createMintTin>, origin: Vector3, elapsed: number): void {
  const flight = mintEase(mintEntrySeconds, mintSettlesSeconds, elapsed);
  tin.box.position.set(
    origin.x + (settledX - origin.x) * flight,
    0.025 + 0.9 * movement(flight) + 0.03 * movement(mintEase(0.28, 0.48, elapsed)),
    origin.z + (settledZ - origin.z) * flight,
  );
  tin.box.rotation.set(
    -0.48 * movement(flight),
    -0.16 + (1 - flight) * 0.85,
    0.69 * movement(flight),
  );
  tin.shadow.position.set(tin.box.position.x, 0.009, tin.box.position.z);
  const grounding = 1 - movement(flight) * 0.65;
  tin.shadow.scale.set(0.43 * grounding, 1, 0.52 * grounding);
  tin.hinge.rotation.x =
    -1.68 *
    mintEase(0.57, mintFlickSeconds, elapsed) *
    (1 - mintEase(mintBouncesSeconds, 2.15, elapsed));
}

function moveClod(tin: ReturnType<typeof createMintTin>, elapsed: number): void {
  tin.dirt.visible = elapsed >= mintFlickSeconds;
  const fly = mintEase(mintFlickSeconds, mintContactSeconds, elapsed);
  const bounce = mintEase(mintContactSeconds, mintBouncesSeconds, elapsed);
  tin.dirt.position.set(
    settledX + (0.08 - settledX) * fly + 1.17 * bounce,
    0.16 + 0.69 * fly - 0.77 * bounce + 0.15 * movement(fly) + 0.3 * movement(bounce),
    settledZ + 0.16 * fly + 0.13 * bounce,
  );
  tin.dirt.rotation.set(0.8 + elapsed * 7, elapsed * 9, 1.6 - elapsed * 6);
}

const upright = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.22);

function react(gopher: GopherModel, elapsed: number, look: Vector3, body: Quaternion): void {
  const squint = elapsed >= 1.1 && elapsed <= 1.43 ? (elapsed - 1.1) / 0.33 : undefined;
  gopher.pose(
    "Idle",
    0.18,
    {
      clip: "Land",
      progress: mintEase(-0.11, 0.45, elapsed),
      weight: 1 - mintEase(0.02, 0.36, elapsed),
    },
    squint,
  );
  const faceTin = mintEase(0.18, 0.59, elapsed) * (1 - mintEase(1.83, mintEndSeconds, elapsed));
  gopher.root.quaternion.slerp(upright, faceTin);
  const curiosity = mintEase(0.11, 0.55, elapsed) * (1 - mintEase(1.16, 1.37, elapsed));
  look.set(0.85, -0.3 + 0.4 * mintEase(0.89, 1.14, elapsed), 0.23);
  if (curiosity > 0) {
    // The replay's aim method banks the whole rig in flight. Keep only the neck/muzzle turn here.
    body.copy(gopher.root.quaternion);
    gopher.aimHeadAlong(look, curiosity * 0.48);
    gopher.root.quaternion.copy(body);
  }
  const jolt = mintEase(1.1, 1.25, elapsed) * (1 - mintEase(1.4, 1.72, elapsed));
  gopher.root.position.x -= 0.24 * jolt;
  gopher.root.position.y += 0.13 * jolt;
  gopher.root.rotateX(-0.3 * jolt);
  gopher.root.rotateZ(-0.17 * jolt);
  const shame = mintEase(1.25, 1.64, elapsed) * (1 - mintEase(1.91, 2.24, elapsed));
  if (shame > 0) gopher.expressSulk(shame * 0.82);
}

/** A small tin is flung from the existing tunnel mouth and immediately regretted. */
export function createMintCameo(anchor: Vector3, exit: Vector3) {
  const tin = createMintTin();
  tin.root.position.copy(anchor);
  tin.root.visible = false;
  const origin = exit.clone().sub(anchor);
  const look = new Vector3();
  const body = new Quaternion();
  const closeup = new PerspectiveCamera();
  return {
    root: tin.root,
    update(elapsed: number, gopher: GopherModel, camera: PerspectiveCamera): void {
      tin.root.visible = elapsed >= mintEntrySeconds;
      if (!tin.root.visible) return;
      // Once the gag is done, its props stay in the scene while the replay continues.
      const t = Math.min(mintEndSeconds, elapsed);
      tinToss(tin, origin, t);
      moveClod(tin, t);
      adjustCamera(anchor, t, camera, closeup);
      if (t >= 0) react(gopher, t, look, body);
    },
    dispose(): void {
      tin.dispose();
    },
  };
}
