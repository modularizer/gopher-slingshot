/** Reconstructed from the approved Bad Lid recording; uses the real lobby outfit. */
import {
  CylinderGeometry,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import type { GopherModel } from "../../../gopher/gopherModel";
import { disposeTurntableArt } from "../../../gopher/disposeTurntableArt";
import { apexActing } from "../../apex/apexActing";

const blend = MathUtils.smoothstep;
const fizzAt = 2.81;
export const badLidSeconds = 5.6;

function buildCup() {
  const prop = new Group(),
    cup = new Group(),
    lid = new Group();
  prop.add(cup, lid);
  const teal = new MeshStandardMaterial({ color: 0x167f81, roughness: 0.43 });
  const cream = new MeshStandardMaterial({ color: 0xf6dcb0, roughness: 0.58 });
  const latte = new MeshStandardMaterial({ color: 0xd28033, roughness: 0.39 });
  const body = new Mesh(new CylinderGeometry(0.087, 0.06, 0.187, 28), teal);
  cup.add(body);
  for (const [height, radius] of [
    [0.08, 0.087],
    [-0.08, 0.065],
  ] as const) {
    const lip = new Mesh(new TorusGeometry(radius, 0.006, 6, 28), cream);
    lip.rotation.x = -Math.PI / 2;
    lip.position.y = height;
    cup.add(lip);
  }
  const mark = new Mesh(new CylinderGeometry(0.028, 0.028, 0.005, 20), cream);
  mark.position.set(0, 0.002, 0.076);
  mark.rotation.x = Math.PI / 2;
  cup.add(mark);
  const dot = new Mesh(new SphereGeometry(0.011, 8, 6), teal);
  dot.position.set(0, 0.002, 0.079);
  dot.scale.z = 0.3;
  cup.add(dot);
  const creamTop = new Mesh(new CylinderGeometry(0.087, 0.094, 0.02, 28), cream);
  lid.add(creamTop);
  const straw = new Mesh(new CylinderGeometry(0.006, 0.006, 0.073, 8), cream);
  straw.position.set(0.023, 0.043, 0.024);
  straw.rotation.z = -0.14;
  lid.add(straw);
  const drops = new InstancedMesh(new SphereGeometry(1, 7, 5), latte, 32);
  drops.frustumCulled = false;
  prop.add(drops);
  return { prop, cup, lid, drops };
}

function throwDrops(drops: InstancedMesh, pose: Object3D, t: number): void {
  const age = t - fizzAt;
  drops.visible = age > 0 && age < 0.82;
  if (!drops.visible) return;
  for (let i = 0; i < drops.count; i++) {
    const theta = i * 2.39996;
    const speed = 0.44 + (i % 7) * 0.088;
    const radius = age * (0.25 + (i % 5) * 0.14);
    const up = 0.63 + speed * age - age * age * 1.81;
    pose.position.set(
      0.275 + Math.cos(theta) * radius,
      up + Math.cos(i) * 0.035,
      0.26 + Math.sin(theta) * radius,
    );
    pose.scale.setScalar((0.006 + (i % 4) * 0.0035) * (1 - blend(age, 0.52, 0.83)));
    pose.updateMatrix();
    drops.setMatrixAt(i, pose.matrix);
  }
  drops.instanceMatrix.needsUpdate = true;
}

export function lobbyBadLid(model: GopherModel) {
  const { prop, cup, lid, drops } = buildCup();
  const pose = new Object3D(),
    hand = new Vector3();
  const acting = apexActing(model.root);
  const head = model.root.getObjectByName("Head");
  const original = model.root.quaternion.clone();
  model.root.add(prop);
  return {
    draw(t: number): void {
      model.pose("Idle", (0.13 + t * 0.14) % 1);
      model.root.quaternion.copy(original);
      const take = blend(t, 0.48, 1.29) * (1 - blend(t, 3.65, 4.44));
      const sip = blend(t, 1.51, 2.16) * (1 - blend(t, 2.84, 3.16));
      const surprise = blend(t, 2.78, 2.94) * (1 - blend(t, 3.36, 3.76));
      prop.visible = t < 4.95;
      prop.scale.setScalar(0.01 + 0.99 * blend(t, 0.02, 0.32) * (1 - blend(t, 4.43, 4.94)));
      cup.position.set(0.34 - 0.085 * take, 0.12 + 0.32 * take + 0.17 * sip, 0.21 + 0.12 * take);
      cup.rotation.z = -0.47 * sip + 0.29 * surprise;
      const past = Math.max(0, t - fizzAt);
      lid.visible = past < 0.88;
      lid.position
        .copy(cup.position)
        .add(
          hand.set(
            0.055 * sip + 0.84 * past,
            0.099 + 1.41 * past - 1.86 * past * past,
            -0.04 * sip + past * 0.14,
          ),
        );
      lid.rotation.set(past * 9.9, 0, past * -6.7 + cup.rotation.z);
      acting.right(cup.localToWorld(hand.set(0, -0.032, -0.043)), take);
      acting.look(cup.localToWorld(hand.set(0, 0.11, 0)), 0.46 * sip);
      head?.rotateX(-0.19 * sip - 0.15 * surprise);
      head?.rotateZ(-0.075 * sip + 0.14 * surprise);
      model.root.rotateZ(0.1 * surprise);
      acting.mouth(0.05 * sip + 0.27 * surprise);
      throwDrops(drops, pose, t);
    },
    dispose(): void {
      model.root.quaternion.copy(original);
      model.pose("Idle", 0.15);
      prop.removeFromParent();
      disposeTurntableArt(prop);
      drops.dispose();
    },
  };
}
