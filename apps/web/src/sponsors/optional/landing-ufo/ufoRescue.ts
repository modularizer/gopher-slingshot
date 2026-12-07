/** Optional reconstruction of the approved saucer pickup, on the actual ocean replay stage. */
import {
  Group,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
  type PerspectiveCamera,
  type Scene,
} from "three";
import { fade } from "../../../gopher/cinematicFlight";
import { disposeTurntableArt } from "../../../gopher/disposeTurntableArt";
import type { GopherModel } from "../../../gopher/gopherModel";
import { rescueFloat, saucerArt, tractorBeam } from "./ufoArt";

export const ufoRescueDuration = 5.45;

/** All timings are after splashdown; the ordinary replay is responsible for the real touchdown. */
export function ufoRescueBeat(t: number) {
  return {
    float: fade(0.24, 0.83, t),
    approach: fade(0.9, 2.12, t),
    beam: fade(2.0, 2.38, t) * (1 - fade(4.15, 4.54, t)),
    lift: fade(2.78, 4.17, t),
    exit: fade(4.18, 5.32, t),
  };
}

export function createUfoRescue(scene: Scene, touchdown: Vector3) {
  const deck = new Group();
  const float = rescueFloat();
  const { shell, light, belly } = saucerArt();
  const { beam: ray, uniforms } = tractorBeam();
  const disturbance = new Mesh(
    new RingGeometry(0.94, 1, 44),
    new MeshBasicMaterial({ color: "#9fe8de", transparent: true, opacity: 0, depthWrite: false }),
  );
  disturbance.rotation.x = -Math.PI / 2;
  deck.add(float, shell, ray, disturbance);
  deck.position.copy(touchdown).add(new Vector3(0, -0.09, 0));
  deck.visible = false;
  scene.add(deck);
  const rider = new Vector3();
  const cameraBase = new Vector3();
  const frameAt = new Vector3();
  const sight = new Vector3();
  const upright = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -0.18);
  let borrowed: { gopher: GopherModel; visible: boolean } | undefined;

  return {
    duration: ufoRescueDuration,
    update(t: number, gopher: GopherModel, camera: PerspectiveCamera): void {
      deck.visible = t > 0.14;
      if (!deck.visible) {
        if (borrowed) borrowed.gopher.root.visible = borrowed.visible;
        return;
      }
      borrowed ??= { gopher, visible: gopher.root.visible };
      const phase = ufoRescueBeat(t);
      const bob = Math.sin(t * 5.9);
      const unaligned = 1 - phase.approach;
      const weight = 3.48 + 0.9 * unaligned;
      shell.position.set(
        -6.6 * unaligned + phase.exit * 6.6,
        weight + 0.08 * bob + phase.exit * 4.1,
        -0.43 - unaligned * 3.5 - phase.exit * 2.3,
      );
      shell.rotation.set(0.03 * bob, t * 0.6, -0.29 * unaligned + 0.18 * phase.exit);
      shell.visible = t > 0.87;
      belly.scale.setScalar(0.94 + phase.beam * 0.18);
      light.intensity = phase.beam * 17;
      const low = 0.025;
      const high = shell.position.y - 0.4;
      ray.position.set(shell.position.x, (high + low) / 2, shell.position.z);
      ray.scale.set(1, high - low, 1);
      ray.visible = phase.beam > 0.01;
      uniforms.t.value = t;
      uniforms.light.value = phase.beam;
      disturbance.position.set(shell.position.x, 0.06, shell.position.z);
      disturbance.scale.setScalar(0.92 + 0.12 * bob);
      disturbance.material.opacity = 0.44 * phase.beam;
      disturbance.visible = ray.visible;
      float.visible = t > 0.32 && phase.exit < 0.1;
      float.position.set(
        shell.position.x * phase.lift,
        0.13 + 0.065 * bob + 3.03 * phase.lift,
        shell.position.z * phase.lift,
      );
      float.rotation.set(bob * 0.09 * (1 - phase.lift), 0.09 * t, bob * 0.05);
      rider.copy(deck.position).add(float.position);
      rider.y -= 0.29;
      const floatIn = phase.float;
      gopher.root.visible = phase.exit < 0.1 && borrowed.visible;
      gopher.root.position.lerp(rider, floatIn);
      gopher.root.quaternion.slerp(upright, floatIn);
      gopher.pose("Wave", 0.18 + ((t * 0.72) % 1) * 0.68, {
        clip: "Crash",
        progress: 0.98,
        weight: 1 - floatIn,
      });

      const cameraBlend = fade(0.15, 1.4, t);
      const portrait = Math.max(0, 0.9 / camera.aspect - 1);
      cameraBase
        .copy(deck.position)
        .add(frameAt.set(-1.4 + t * 0.11, 2.5 + phase.lift * 1.2, 8.15 + portrait * 2.1));
      sight.copy(deck.position).add(frameAt.set(0, 1.38 + 0.86 * phase.lift, -0.5));
      camera.position.lerp(cameraBase, cameraBlend);
      if (cameraBlend > 0) camera.lookAt(sight);
      camera.fov += (42 - camera.fov) * cameraBlend;
      camera.updateProjectionMatrix();
    },
    dispose(): void {
      if (borrowed) borrowed.gopher.root.visible = borrowed.visible;
      deck.removeFromParent();
      disposeTurntableArt(deck);
    },
  };
}
