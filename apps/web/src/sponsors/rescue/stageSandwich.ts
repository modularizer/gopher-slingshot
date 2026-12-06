/** Pose Jerry's real hand bones against the winched sandwich and time the bite. */
import {
  type Group,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  SphereGeometry,
  Vector3,
  type Mesh,
  type PerspectiveCamera,
} from "three";
import { fade } from "../../gopher/cinematicFlight";
import type { GopherModel } from "../../gopher/gopherModel";
import { disposeSandwich, makeSandwich } from "./sandwichModel";

// Timed relative to contact, not the beginning of the standalone preview.
export const mealRelease = 3.04;
export const mealBite = 3.62;
export const mealClear = 4.56;
export const ringStart = 4.65;
export const sandwichDelay = ringStart - 1.35;
const localZ = new Vector3(0, 0, 1);

function pawReach(upper: Object3D, forearm: Object3D, paw: Object3D) {
  const target = new Vector3();
  const origin = new Vector3();
  const carried = new Vector3();
  const direction = new Vector3();
  const toward = new Vector3();
  const rotation = new Quaternion();
  const parent = new Quaternion();
  const upperDefault = new Quaternion();
  const forearmDefault = new Quaternion();
  function joint(bone: Object3D): void {
    bone.getWorldPosition(origin);
    bone.parent?.getWorldQuaternion(parent);
    parent.invert();
    paw.getWorldPosition(carried);
    direction.copy(carried).sub(origin).applyQuaternion(parent).normalize();
    toward.copy(target).sub(origin).applyQuaternion(parent).normalize();
    rotation.setFromUnitVectors(direction, toward);
    bone.quaternion.premultiply(rotation);
    bone.updateWorldMatrix(false, true);
  }
  return (world: Vector3, weight: number): void => {
    target.copy(world);
    upperDefault.copy(upper.quaternion);
    forearmDefault.copy(forearm.quaternion);
    for (let i = 0; i < 6; i++) {
      joint(forearm);
      joint(upper);
    }
    upper.quaternion.slerp(upperDefault, 1 - weight);
    forearm.quaternion.slerp(forearmDefault, 1 - weight);
    upper.updateWorldMatrix(false, true);
  };
}

function rigHands(gopher: GopherModel) {
  const bone = (name: string) =>
    gopher.root.getObjectByName(name) ?? gopher.root.getObjectByName(name.replace(".", ""));
  const punches = ["L", "R"].flatMap((side) => {
    const chain = bone("UpperArm." + side);
    const forearm = bone("Forearm." + side);
    const paw = bone("Hand." + side);
    return chain && forearm && paw ? [{ side, reach: pawReach(chain, forearm, paw) }] : [];
  });
  const jaw = gopher.root.getObjectByName("Jaw");
  const head = gopher.root.getObjectByName("Head");
  const jawBase = jaw?.quaternion.clone();
  const headBase = head?.quaternion.clone();
  return { punches, jaw, jawBase, head, headBase };
}

function scatterCrumbs(root: Group) {
  const area = new SphereGeometry(1, 6, 4);
  const surface = new MeshStandardMaterial({ color: 0xe4ac60, roughness: 0.86 });
  const mesh = new InstancedMesh(area, surface, 21);
  const pose = new Object3D();
  root.add(mesh);
  mesh.visible = false;
  mesh.frustumCulled = false;
  return {
    update(t: number, center: Vector3): void {
      const age = t - mealBite - 0.12;
      mesh.visible = age >= 0 && age < 0.61;
      if (!mesh.visible) return;
      for (let i = 0; i < mesh.count; i++) {
        const a = i * 2.399963;
        const lift = 0.27 + (0.48 * ((i * 113) % 29)) / 29;
        const r = age * (0.245 + (0.52 * ((i * 31) % 13)) / 13);
        const s = (0.005 + (0.008 * (i % 5)) / 5) * (1 - fade(0.37, 0.61, age));
        pose.position
          .copy(center)
          .add(new Vector3(Math.sin(a) * r, age * lift - 1.32 * age ** 2, Math.cos(a) * r));
        pose.rotation.set(a + age * 9, i + age * 3, a);
        pose.scale.set(s * 1.32, s, 0.74 * s);
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose(): void {
      area.dispose();
      surface.dispose();
      mesh.removeFromParent();
    },
  };
}

const mouthBeat = (t: number): number => fade(3.34, 3.63, t) * (1 - fade(3.78, 4.04, t));

export function stageSandwich(root: Group) {
  const meal = makeSandwich();
  root.add(meal);
  const crumbs = scatterCrumbs(root);
  let handRig: ReturnType<typeof rigHands> | undefined;
  const offer = new Vector3();
  const bite = new Vector3();
  const grip = new Vector3();
  const focus = new Vector3();
  const eye = new Vector3();
  const jawWorld = new Vector3();
  const brief = new Vector3();
  const orientation = new Quaternion();
  const turn = new Quaternion();

  function position(t: number, hook: Vector3, gopher: GopherModel): void {
    const feed = mouthBeat(t);
    const lower = fade(1.24, 2.76, t);
    offer.copy(gopher.root.localToWorld(brief.set(0, 0.4, 0.27)));
    root.worldToLocal(offer);
    const tilt = 1 - fade(2.34, 2.81, t);
    meal.position.copy(hook);
    meal.position.y -= 0.35;
    meal.position.lerp(offer, lower);
    meal.position.x += Math.sin(t * 4.5) * 0.12 * tilt;
    meal.position.z += Math.cos(t * 5.2) * 0.14 * tilt;
    if (handRig?.jaw) {
      handRig.jaw.getWorldPosition(jawWorld);
      gopher.root.getWorldQuaternion(orientation);
      bite.copy(jawWorld).add(brief.set(-0.24, -0.027, 0.098).applyQuaternion(orientation));
      root.worldToLocal(bite);
      meal.position.lerp(bite, feed);
    }
    meal.rotation.set(
      -0.075 + tilt * 0.23,
      0.1 + Math.sin(t * 5) * 0.25 * tilt - feed * 0.24,
      -0.025 + 0.32 * tilt * Math.sin(t * 6) + feed * 0.08,
    );
    const gone = fade(4.2, mealClear, t);
    const biteShrink = 1 - fade(mealBite + 0.03, mealBite + 0.2, t) * 0.14;
    meal.scale.set(
      0.62 * biteShrink * (1 - gone * 0.72),
      0.6 * (1 - gone * 0.72),
      0.6 * (1 - gone * 0.72),
    );
    meal.position.y -= gone * 0.29;
    meal.position.z += gone * 0.07;
    meal.updateMatrixWorld(true);
  }

  function pose(t: number): void {
    const reach = fade(2.42, 2.93, t) * (1 - fade(4.28, mealClear, t));
    if (!handRig || reach <= 0) return;
    for (const entry of handRig.punches) {
      grip.set(entry.side === "L" ? -0.39 : 0.39, -0.1, -0.14);
      meal.localToWorld(grip);
      entry.reach(grip, reach);
    }
    const chew = fade(mealBite + 0.12, mealBite + 0.22, t) * (1 - fade(4.19, 4.42, t));
    if (handRig.jaw && handRig.jawBase) {
      turn.setFromAxisAngle(
        brief.set(1, 0, 0),
        mouthBeat(t) * 0.21 + chew * 0.1 * (1 + Math.cos(t * 39)),
      );
      handRig.jaw.quaternion.copy(handRig.jawBase).multiply(turn);
    }
    if (handRig.head && handRig.headBase) {
      turn.setFromAxisAngle(localZ, -0.07 * mouthBeat(t) + chew * 0.055 * Math.sin(t * 16));
      handRig.head.quaternion.copy(handRig.headBase).multiply(turn);
    }
  }

  return {
    update(
      t: number,
      hook: Vector3,
      gopher: GopherModel,
      cable: Mesh,
      bridge: (cable: Mesh, start: Vector3, end: Vector3) => void,
    ): boolean {
      meal.visible = t >= 1.15 && t < mealClear;
      if (!meal.visible) {
        crumbs.update(t, bite);
        return false;
      }
      if (t > 2.27)
        gopher.pose("Idle", (t * 0.27) % 1, {
          clip: "Wave",
          progress: 0.2 + ((t * 0.68) % 1) * 0.74,
          weight: 1 - fade(2.27, 2.66, t),
        });
      handRig ??= rigHands(gopher);
      gopher.root.updateMatrixWorld(true);
      position(t, hook, gopher);
      const picked = fade(mealRelease, mealRelease + 0.56, t);
      grip.set(-0.2, 0.13, 0).add(meal.position);
      grip.lerp(hook, picked);
      if (picked < 0.993) bridge(cable, hook, grip);
      cable.visible = picked < 0.993;
      pose(t);
      crumbs.update(t, bite);
      return true;
    },
    camera(camera: PerspectiveCamera, t: number, gopher: GopherModel): void {
      if (t < 2.2 || t > 5.07) return;
      const close = fade(2.2, 2.92, t) * (1 - fade(4.44, 5.07, t));
      focus.copy(gopher.root.position).add(brief.set(0, 0.49, 0.17));
      eye.copy(focus).add(brief.set(-0.86 + fade(2.9, 4.6, t) * 0.48, 0.46, 2.04));
      camera.getWorldDirection(grip).multiplyScalar(3.5).add(camera.position);
      camera.position.lerp(eye, close);
      camera.lookAt(grip.lerp(focus, close));
      camera.fov += (42 - camera.fov) * close;
      camera.updateProjectionMatrix();
    },
    dispose(): void {
      disposeSandwich(meal);
      crumbs.dispose();
    },
  };
}
