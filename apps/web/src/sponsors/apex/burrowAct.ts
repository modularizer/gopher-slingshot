/** Burrow Bar unwrapping, escaped chocolate, and the wrong thing eaten. */
import { Vector3, type PerspectiveCamera, type Scene } from "three";
import { fade } from "../../gopher/cinematicFlight";
import type { GopherModel } from "../../gopher/gopherModel";
import { apexActing } from "./apexActing";
import { createBurrowProp } from "./burrowProp";

const edits = [
  [0, 0.06],
  [0.18, 1.36],
  [0.69, 2.36],
  [1.12, 3.58],
  [1.38, 4.48],
  [1.97, 5.65],
  [2.48, 6.38],
  [2.86, 6.92],
] as const;
function retimeBurrow(seconds: number): number {
  const last = edits.at(-1);
  for (let i = 1; i < edits.length; i++) {
    const a = edits[i - 1],
      b = edits[i];
    if (!a || !b || seconds >= b[0]) continue;
    const t = Math.max(0, (seconds - a[0]) / (b[0] - a[0]));
    return a[1] + t * (b[1] - a[1]);
  }
  return last?.[1] ?? 0;
}

export function createBurrowAct(gopher: GopherModel, scene: Scene, at: Vector3) {
  const props = createBurrowProp();
  scene.add(props.bar, props.tab, props.wrapper);
  const rig = apexActing(gopher.root);
  const wrap = new Vector3();
  const cacao = new Vector3();
  const mouth = new Vector3();
  const tabPoint = new Vector3();
  const left = new Vector3();
  const right = new Vector3();
  const face = new Vector3();
  const grip = new Vector3();
  const cameraTarget = new Vector3();
  const orbit = new Vector3();
  return {
    update(gag: number, camera: PerspectiveCamera, weight: number): void {
      // Editorial time remap, not a fast-forward: clear tear, drift, gulp, then fall.
      const t = retimeBurrow(gag);
      const tear = fade(1.36, 2.36, t);
      const escape = fade(2.21, 4.25, t);
      const missed = fade(3.2, 3.58, t) * (1 - fade(4.14, 4.56, t));
      const eat = fade(4.48, 5.65, t);
      const chew = fade(5.63, 5.78, t) * (1 - fade(6.37, 6.65, t));
      const crumple = fade(5.48, 6.08, t);
      const blank = fade(6.36, 6.6, t);

      const recoil = fade(5.73, 5.85, t) * (1 - fade(6.01, 6.34, t));
      const gulp = fade(6.13, 6.29, t) * (1 - fade(6.39, 6.62, t));
      const sway = Math.sin(t * 1.82);
      const bob = Math.sin(t * 2.1) * 0.024;
      const anchor = gopher.root.position
        .copy(at)
        .add(new Vector3(-0.035 * blank, bob + recoil * 0.075, -0.13 * recoil));
      const blink = Math.max(
        ...[0.64, 2.42, 4.12, 6.18, 7.83].map((beat) =>
          Math.max(0, 1 - Math.abs(t - beat) / 0.115),
        ),
      );
      gopher.pose("Idle", 0.23 + 0.08 * sway, undefined, blink);
      gopher.root.rotation.set(
        -0.19 - 0.14 * missed - 0.23 * recoil + 0.19 * gulp,
        0.04 + 0.16 * escape * (1 - eat),
        0.14 * sway * (1 - eat) - 0.2 * missed,
      );

      wrap.set(-0.01 + 0.054 * tear, 0.482 + bob * 0.5, 0.245 + 0.019 * tear).add(anchor);
      cacao.copy(wrap).add(new Vector3(0.95 * escape, 0.58 * escape, -0.24 * escape));
      const slide = fade(2.18, 2.76, t);
      cacao.x += 0.19 * slide;
      cacao.z -= 0.034 * (1 - slide);
      face.copy(cacao).lerp(at.clone().add(new Vector3(0.18, 1.3, 1.7)), fade(4, 4.63, t));
      rig.look(face, 0.68 * (1 - 0.72 * eat));
      rig.mouth(
        0.28 * missed +
          0.1 * recoil +
          0.49 * chew * Math.abs(Math.sin((t - 5.58) * 16)) +
          0.18 * (eat - crumple),
      );
      rig.mouthPoint(mouth);
      wrap.lerp(mouth, eat);
      wrap.y -= 0.014 * eat + Math.sin(t * 31) * chew * 0.006;
      const wrapper = props.wrapper;
      wrapper.position.copy(wrap);
      wrapper.rotation.set(-0.43 + 0.22 * tear, -0.05 + 0.17 * tear, -0.15 * tear + 0.63 * eat);
      wrapper.scale.setScalar(weight * (1 - blank * 0.92));
      wrapper.visible = blank < 0.985;

      const foil = props.tab;
      tabPoint
        .copy(wrap)
        .add(new Vector3(0.156 + 0.164 * tear, 0.021 + tear * 0.055, 0.008))
        .lerp(anchor.clone().add(new Vector3(0.68, -0.34, 0.3)), fade(2.65, 6.4, t));
      foil.position.copy(tabPoint);
      foil.rotation.copy(wrapper.rotation);
      foil.rotation.x -= 2.8 * fade(2.15, 6.4, t);
      foil.rotation.z += 2.1 * fade(2.15, 6.4, t);
      foil.visible = t < 6.39;
      foil.scale.setScalar(weight);

      const bar = props.bar;
      bar.position.copy(cacao);
      bar.rotation.set(-0.39 - escape * 2.4, -0.24 + escape * 1.8, escape * 1.91);
      bar.visible = t >= 2.19 && t < 6.49;
      bar.scale.setScalar(weight);
      props.shape(tear, crumple);
      // Grip targets follow the wrapper and the torn foil; an empty paw chases the runaway bar.
      grip.set(-0.114 * (1 - crumple * 0.35), -0.01, -0.018).applyQuaternion(wrapper.quaternion);
      left.copy(wrap).add(grip);
      right
        .copy(tabPoint)
        .add(new Vector3(-0.017, -0.025, -0.008))
        .lerp(cacao, missed * 0.7);
      right.lerp(anchor.clone().add(new Vector3(0.148, 0.407, 0.24)), fade(4.05, 4.73, t));
      left.lerp(anchor.clone().add(new Vector3(-0.185, 0.329, 0.202)), blank);
      rig.left(left, 1);
      rig.right(right, 1);

      // Wide orbital establishing camera eases into a readable asymmetric two-shot.
      const push = fade(0, 1.15, t);
      const linger = fade(2.48, 3.55, t) * (1 - fade(4.0, 4.68, t));
      orbit.set(0.16 - 0.66 * (1 - push) + 0.11 * linger, 1.94 - 0.56 * push, 2.58 - 0.92 * push);
      camera.position.copy(at).add(orbit);
      cameraTarget
        .copy(at)
        .add(new Vector3(0.055 + 0.16 * linger, 0.41 + 0.095 * linger + 0.129 * recoil, 0));
      camera.fov = 35.8 - push * 2.0;
      camera.lookAt(cameraTarget);
      camera.updateProjectionMatrix();
    },
    hide(): void {
      props.wrapper.visible = props.tab.visible = props.bar.visible = false;
    },
    dispose(): void {
      props.dispose();
    },
  };
}
