/** Let the snack-shaped float tempt Jerry, then send the uncapped tube squealing away. */
import type { BufferGeometry, Object3D } from "three";
import {
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type PerspectiveCamera,
} from "three";
import { fade } from "../../gopher/cinematicFlight";
import type { GopherModel } from "../../gopher/gopherModel";
import { makeRindTube } from "./rindModel";

export const rindRingStart = 4.2;
export const rindDelay = rindRingStart - 1.35;
const pop = 3.09;
const clear = 4.1;

function mouthPucker(gopher: GopherModel) {
  const jaw = gopher.root.getObjectByName("Jaw");
  const head = gopher.root.getObjectByName("Head");
  const jawBase = jaw?.quaternion.clone();
  const headBase = head?.quaternion.clone();
  const steer = new Quaternion();
  const axis = new Vector3(1, 0, 0);
  const nod = new Vector3(0, 0, 1);
  return (t: number): void => {
    const mouth = fade(2.78, 2.96, t) * (1 - fade(3.08, 3.16, t));
    const surprise = fade(3.15, 3.24, t) * (1 - fade(3.41, 3.64, t));
    if (head && headBase) {
      steer.setFromAxisAngle(nod, 0.15 * mouth - 0.22 * surprise);
      head.quaternion.copy(headBase).multiply(steer);
    }
    if (jaw && jawBase) {
      steer.setFromAxisAngle(axis, 0.24 * mouth + 0.32 * surprise);
      jaw.quaternion.copy(jawBase).multiply(steer);
    }
  };
}

function foamPuffs(root: Group) {
  const mesh = new MeshStandardMaterial({
    color: 0xd8f5f6,
    transparent: true,
    roughness: 0.73,
    depthWrite: false,
  });
  const shape = new SphereGeometry(1, 9, 6);
  const puffs = Array.from({ length: 12 }, () => new Mesh(shape, mesh.clone()));
  root.add(...puffs);
  mesh.dispose();
  return (t: number, valve: Vector3): void => {
    for (const [i, puff] of puffs.entries()) {
      const age = t - pop - i * 0.033;
      puff.visible = age >= 0 && age < 0.31;
      if (!puff.visible) continue;
      const r = 0.018 + age * 0.21 + (i % 4) * 0.003;
      puff.position.copy(valve);
      puff.position.x += (0.35 + i * 0.038) * age;
      puff.position.y += 0.16 * age + 0.04 * Math.cos(i * 19.74) * age;
      puff.position.z += 0.3 * age + 0.043 * Math.sin(i * 13.51) * age;
      puff.scale.set(r * 1.45, r * 0.61, r * 0.72);
      puff.material.opacity = 0.26 * (1 - age / 0.31) * Math.min(1, age * 20 + 0.2);
    }
  };
}

function isMesh(node: Object3D): node is Mesh {
  return node instanceof Mesh;
}

function disposeGroup(group: Group): void {
  const paint = new Set<Material>();
  const shape = new Set<BufferGeometry>();
  group.traverse((part) => {
    if (!isMesh(part)) return;
    shape.add(part.geometry);
    if (Array.isArray(part.material))
      part.material.forEach((surface: Material) => paint.add(surface));
    else if (part.material instanceof Material) paint.add(part.material);
  });
  for (const material of paint) {
    if (material instanceof MeshStandardMaterial) material.map?.dispose();
    material.dispose();
  }
  for (const geometry of shape) geometry.dispose();
  group.removeFromParent();
}

export function stageRind(parent: Group) {
  const group = new Group();
  const rind = makeRindTube();
  const foam = foamPuffs(group);
  const float = rind.root;
  const cord = new Vector3();
  const tow = new Vector3();
  const sink = new Vector3();
  const nozzle = new Vector3();
  const eye = new Vector3();
  const focus = new Vector3();
  const fallback = new Vector3();
  const data = new Vector3();
  let mouth: ReturnType<typeof mouthPucker> | undefined;
  group.add(float);
  parent.add(group);

  function animateProp(t: number, hook: Vector3, gopher: GopherModel): void {
    const lower = fade(1.37, 2.72, t);
    const dangle = fade(1.44, 2.18, t) * (1 - fade(2.74, 3.11, t));
    const flip = fade(2.25, 2.79, t);
    const bounce = Math.sin((t - 2.72) * 16.8) * fade(2.72, 2.76, t) * (1 - fade(2.84, 3.1, t));
    const reaction = fade(3.15, 3.26, t) * (1 - fade(3.38, 3.63, t));
    const rise = fade(pop, pop + 0.21, t) * (1 - fade(pop + 0.35, pop + 0.65, t));
    const eject = fade(pop, clear, t);
    const bite = fade(2.79, 3.071, t) * (1 - fade(pop, pop + 0.12, t));
    sink.copy(gopher.root.position);
    sink.add(data.set(-0.026 + 0.109 * bite, 0.245 + 0.077 * bite, 0.17 - 0.185 * bite));
    parent.worldToLocal(sink);
    float.position.copy(hook).add(data.set(-0.13, -0.53, 0.02));
    float.position.lerp(sink, lower);
    float.position.y += bounce * 0.122 + rise * 0.51 + eject * 0.32;
    float.position.x += 0.073 * dangle * Math.sin(t * 8.5) - eject * 2.56;
    float.position.z += 0.15 * eject * Math.sin(t * 22.3);
    float.rotation.set(
      -0.18 + 1.41 * dangle * (1 - flip) + bounce * 0.2 + eject * 7.1 - 0.68 * bite,
      -0.16 + 0.39 * Math.sin(t * 4) * dangle + eject * 6.4,
      0.12 + 0.29 * Math.sin(t * 8.5) * dangle + eject * 8.9,
    );
    float.scale.set(
      0.77 * (1 - 0.58 * eject),
      0.77 * (1 - 0.79 * fade(pop, pop + 0.29, t)),
      0.77 * (1 - 0.66 * eject),
    );
    rind.cap.position.y = 0.048 + 0.11 * fade(pop, pop + 0.24, t);
    rind.cap.rotation.z = fade(pop, pop + 0.3, t) * 1.42;
    float.updateWorldMatrix(false, true);
    rind.valve.getWorldPosition(nozzle);
    group.worldToLocal(nozzle);
    foam(t, nozzle);
    gopher.root.rotation.z -= 0.23 * reaction;
  }

  function stagePose(gopher: GopherModel, t: number): void {
    if (t < 2.39) return;
    const switchPose = fade(2.39, 2.73, t);
    gopher.pose("Idle", (0.23 * t) % 1, {
      clip: "Wave",
      progress: 0.29 + ((t * 0.68) % 1) * 0.68,
      weight: 1 - switchPose,
    });
    mouth ??= mouthPucker(gopher);
    mouth(t);
  }

  return {
    update(
      t: number,
      hook: Vector3,
      gopher: GopherModel,
      cable: Mesh,
      bridge: (object: Mesh, from: Vector3, to: Vector3) => void,
    ): boolean {
      group.visible = t > 1.18 && t < clear;
      if (!group.visible) return false;
      stagePose(gopher, t);
      animateProp(t, hook, gopher);
      tow.set(0.24, 0.104, -0.32);
      float.localToWorld(tow);
      parent.worldToLocal(tow);
      cord.copy(tow).lerp(hook, fade(pop - 0.12, pop + 0.32, t));
      if (t < pop + 0.31) bridge(cable, hook, cord);
      cable.visible = t < pop + 0.31;
      return true;
    },
    camera(camera: PerspectiveCamera, t: number, gopher: GopherModel): void {
      const into = fade(1.91, 2.61, t) * (1 - fade(3.77, 4.52, t));
      if (!into) return;
      const orbit = fade(2.6, 4.05, t);
      const chase = fade(3.18, 3.85, t) * (1 - fade(3.85, 4.14, t));
      focus.copy(gopher.root.position).add(data.set(-0.34 * chase, 0.47, 0.06));
      eye.copy(focus).add(data.set(-0.83 + orbit * 0.77, 0.74 - chase * 0.12, 2.39 + 0.25 * chase));
      camera.getWorldDirection(fallback).multiplyScalar(3.3).add(camera.position);
      camera.position.lerp(eye, into);
      camera.lookAt(fallback.lerp(focus, into));
      camera.fov += (40 - camera.fov) * into;
      camera.updateProjectionMatrix();
    },
    dispose(): void {
      disposeGroup(group);
    },
  };
}
