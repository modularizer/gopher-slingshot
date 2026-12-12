/** The plush is attached to the real chest while both paws meet its sides after each pose. */
import { Group, Quaternion, Vector3, type PerspectiveCamera } from "three";
import { apexActing } from "../sponsors/apex/apexActing";
import { makeCarriedTeddy } from "./carriedTeddyArt";
import { disposeTurntableArt } from "./disposeTurntableArt";
import type { GopherModel } from "./gopherModel";

function calibrateCarry(gopher: GopherModel) {
  const root = gopher.root;
  const chest = root.getObjectByName("Chest");
  const left = root.getObjectByName("HandL") ?? root.getObjectByName("Hand.L");
  const right = root.getObjectByName("HandR") ?? root.getObjectByName("Hand.R");
  return { root, chest, left, right, gesture: apexActing(root, true) };
}

export function createTeddyGift() {
  const wrap = new Group();
  wrap.name = "Teddy Copilot, held in the gopher’s paws";
  const bear = makeCarriedTeddy();
  wrap.add(bear);
  const chestAt = new Vector3();
  const offset = new Vector3();
  const rootRotation = new Quaternion();
  const chestRotation = new Quaternion();
  const leftGoal = new Vector3(),
    rightGoal = new Vector3(),
    scratch = new Vector3();
  let rig: ReturnType<typeof calibrateCarry> | undefined;

  function fit(current: ReturnType<typeof calibrateCarry>): void {
    const { root, chest } = current;
    if (!chest) {
      wrap.position.set(0, 0.402, 0.198);
      wrap.quaternion.identity();
      return;
    }
    root.worldToLocal(chest.getWorldPosition(chestAt));
    root.getWorldQuaternion(rootRotation).invert();
    chest.getWorldQuaternion(chestRotation);
    wrap.quaternion.copy(rootRotation.multiply(chestRotation));
    // Tuck the torso against the belly, just under the muzzle and within wrist reach.
    wrap.position.copy(chestAt).add(offset.set(0, -0.116, 0.194).applyQuaternion(wrap.quaternion));
  }

  return {
    get prop(): Group {
      return wrap;
    },
    hold(gopher: GopherModel): number | undefined {
      if (rig?.root !== gopher.root) rig = calibrateCarry(gopher);
      if (wrap.parent !== rig.root) rig.root.add(wrap);
      wrap.visible = true;
      fit(rig);
      wrap.localToWorld(leftGoal.set(-0.111, -0.024, 0.015));
      wrap.localToWorld(rightGoal.set(0.111, -0.024, 0.015));
      rig.gesture.left(leftGoal, 1);
      rig.gesture.right(rightGoal, 1);
      gopher.syncAccessoriesPose?.();
      if (!rig.left || !rig.right) return;
      return Math.max(
        rig.left.getWorldPosition(scratch).distanceTo(leftGoal),
        rig.right.getWorldPosition(scratch).distanceTo(rightGoal),
      );
    },
    hide(): void {
      wrap.visible = false;
    },
    dispose(): void {
      wrap.removeFromParent();
      disposeTurntableArt(wrap);
    },
  };
}

/** Frame both actors briefly without changing the trajectory or the later landing camera. */
export function teddyCamera() {
  const subject = new Vector3();
  const target = new Vector3();
  const previous = new Vector3();
  const previousLook = new Vector3();
  const desired = new Vector3();
  const direction = new Quaternion();
  return (camera: PerspectiveCamera, gopher: GopherModel, strength: number): void => {
    if (strength <= 0) return;
    gopher.root.getWorldPosition(subject);
    gopher.root.getWorldQuaternion(direction);
    target.set(0, 0.46, 0.13).applyQuaternion(direction).add(subject);
    previous.copy(camera.position).sub(subject);
    camera.getWorldDirection(previousLook);
    previousLook.multiplyScalar(camera.position.distanceTo(target)).add(camera.position);

    desired.set(1.65, 0.42, 2.18).applyQuaternion(direction);
    desired.y = Math.max(0.72, Math.min(1.9, desired.y));
    const yawBefore = Math.atan2(previous.x, previous.z);
    const yawDelta = Math.atan2(desired.x, desired.z) - yawBefore;
    const yaw = yawBefore + strength * Math.atan2(Math.sin(yawDelta), Math.cos(yawDelta));
    const oldDistance = Math.hypot(previous.x, previous.z);
    // Interpolate on an arc; a straight blend across opposite viewpoints zooms through the gopher.
    const distance = Math.max(2.18, oldDistance + (2.79 - oldDistance) * strength);
    camera.position.set(
      subject.x + distance * Math.sin(yaw),
      subject.y + previous.y + (desired.y - previous.y) * strength,
      subject.z + distance * Math.cos(yaw),
    );
    camera.lookAt(previousLook.lerp(target, strength));
  };
}

export function teddyPeek(seconds: number): number {
  if (seconds < 2.55) return 0.8 * Math.max(0, Math.min(1, (2.55 - seconds) / 1.15));
  // A second front-quarter moment in the air, then leave terrain and rescue framing intact.
  if (seconds < 7.65 || seconds >= 9.25) return 0;
  return 0.64 * Math.sin(((seconds - 7.65) / 1.6) * Math.PI);
}
