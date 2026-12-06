/** In weightlessness, one bad soda tab turns the gopher into an emergency thruster. */
import type { PerspectiveCamera, Scene } from "three";
import {
  Color,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from "three";
import { fade } from "../../gopher/cinematicFlight";
import type { GopherModel } from "../../gopher/gopherModel";
import { apexActing } from "./apexActing";
import { createFizzCan } from "./fizzCan";

const count = 85;
function fizzJet(scene: Scene) {
  const bubbles = new InstancedMesh(
    new IcosahedronGeometry(1, 1),
    new MeshStandardMaterial({ color: "#fff5ce", roughness: 0.22, metalness: 0.09 }),
    count,
  );
  bubbles.name = "Acorn Fizz · pressurized foam";
  bubbles.instanceMatrix.setUsage(DynamicDrawUsage);
  bubbles.frustumCulled = false;
  const p = new Object3D();
  const d = new Vector3();
  const warm = new Color("#ffbf65");
  const pale = new Color("#fff5e0");
  for (let i = 0; i < count; ++i) bubbles.setColorAt(i, pale.clone().lerp(warm, (i % 11) * 0.044));
  scene.add(bubbles);
  return {
    bubbles,
    paint(t: number, mouth: Vector3, jet: Vector3, weight: number): void {
      const power = fade(0.63, 0.76, t) * (1 - fade(1.72, 2.27, t));
      bubbles.visible = power > 0.003 && weight > 0.005;
      if (!bubbles.visible) return;
      for (let i = 0; i < count; ++i) {
        const f = (i * 0.618034) % 1;
        const a = i * 2.39996;
        const age = (t * (1.64 + f * 0.27) + f) % 1;
        const spread = age * (0.02 + (i % 7) * 0.015);
        const length = age * (0.49 + 0.53 * f) * (0.42 + 0.58 * power);
        d.set(Math.cos(a) * spread, Math.sin(a) * spread, Math.sin(a * 2.1) * spread);
        p.position.copy(mouth).addScaledVector(jet, length).add(d);
        const foam = (0.006 + (i % 5) * 0.006 + age * 0.009) * power * weight;
        p.scale.set(foam, foam * (1 + age * 0.39), foam);
        p.rotation.set(a, a * 1.3, age * 1.7);
        p.updateMatrix();
        bubbles.setMatrixAt(i, p.matrix);
      }
      bubbles.instanceMatrix.needsUpdate = true;
    },
    dispose(): void {
      bubbles.removeFromParent();
      bubbles.geometry.dispose();
      bubbles.material.dispose();
      bubbles.dispose();
    },
  };
}

export function createFizzAct(gopher: GopherModel, scene: Scene, at: Vector3) {
  const can = createFizzCan();
  const stream = fizzJet(scene);
  const rig = apexActing(gopher.root);
  const mouth = new Vector3();
  const aim = new Vector3();
  const holding = new Vector3();
  const left = new Vector3();
  const right = new Vector3();
  const focus = new Vector3();
  scene.add(can.root);
  const hide = (): void => {
    can.root.visible = stream.bubbles.visible = false;
  };
  return {
    hide,
    update(t: number, camera: PerspectiveCamera, weight: number): void {
      const crack = fade(0.42, 0.72, t);
      const spray = fade(0.64, 0.97, t) * (1 - fade(1.58, 2.13, t));
      const recoil = fade(0.62, 1.37, t) * (1 - fade(1.66, 2.59, t));
      const squint = fade(0.73, 0.84, t) * (1 - fade(0.93, 1.1, t));
      const release = fade(1.71, 2.55, t);
      const settle = fade(2.22, 2.84, t);
      const flutter = Math.sin(t * 33) * spray;
      gopher.pose("Idle", 0.21 + 0.045 * Math.sin(t * 4), undefined, 0.72 * squint);
      gopher.root.position
        .copy(at)
        .add(new Vector3(-0.46 * recoil, 0.033 * Math.sin(t * 2.3), -0.12 * recoil));
      gopher.root.rotation.set(
        -0.17 - 0.36 * recoil,
        0.08 + 0.22 * release,
        0.64 * recoil - 0.16 * spray,
      );
      holding
        .copy(gopher.root.position)
        .add(
          new Vector3(
            0.105 + 0.13 * recoil + 0.57 * release,
            0.55 - 0.1 * recoil + 0.29 * release,
            0.26 + 0.07 * recoil,
          ),
        );
      can.root.visible = weight > 0.005 && settle < 0.97;
      can.root.position.copy(holding);
      can.root.scale.setScalar(weight * (1 - 0.7 * settle));
      // Neck and tab are visible to camera. Recoil pitches the can across the frame.
      can.root.rotation.set(
        0.22 + 0.34 * recoil + 1.62 * release,
        0.12 + 0.45 * release,
        -0.23 - 0.93 * recoil + 0.09 * flutter - 1.6 * release,
      );
      can.crack(crack);
      can.jetMouth.getWorldPosition(mouth);
      aim.set(0.1, 1, 0.16).applyQuaternion(can.root.quaternion).normalize();
      stream.paint(t, mouth, aim, weight);

      focus.copy(holding).add(new Vector3(0.16 * recoil, 0.02, 0.04));
      rig.look(focus, 0.36 + 0.27 * recoil);
      rig.mouth(0.48 * spray + 0.18 * recoil);
      left.copy(holding).add(new Vector3(-0.096, 0.094 + crack * 0.013, 0.0));
      left.lerp(
        gopher.root.position.clone().add(new Vector3(-0.29, 0.57, 0.19)),
        fade(0.71, 1.09, t),
      );
      right.copy(holding).add(new Vector3(0.039, -0.053, -0.024));
      right.lerp(gopher.root.position.clone().add(new Vector3(0.224, 0.65, 0.17)), release);
      rig.left(left, 1 - settle);
      rig.right(right, 1 - settle);

      const inShot = fade(0, 0.43, t);
      camera.position
        .copy(at)
        .add(new Vector3(0.28 - 0.3 * inShot, 1.52 + 0.18 * recoil, 1.8 + 0.16 * recoil));
      camera.fov = 35 + 3.7 * recoil;
      camera.lookAt(
        focus
          .copy(at)
          .add(new Vector3(0.06 + 0.14 * release - 0.073 * recoil, 0.49 + 0.12 * spray, 0)),
      );
      camera.updateProjectionMatrix();
    },
    dispose(): void {
      can.dispose();
      stream.dispose();
    },
  };
}
