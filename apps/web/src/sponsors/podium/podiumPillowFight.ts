/** Overlay one plush slap on a real displacement; the authoritative actor motion stays intact. */
import { Quaternion, Vector3, type Object3D, type Scene } from "three";
import { apexActing } from "../apex/apexActing";
import { type Actor } from "../../gopher/podiumChoreography";
import { pillowFeathers } from "./pillowFeathers";
import { pillowMesh } from "./pillowMesh";

const anticipation = 0.31;
const release = 0.35;
const clamp = (n: number): number => Math.max(0, Math.min(1, n));
const smooth = (t: number): number => clamp(t) ** 2 * (3 - 2 * clamp(t));

export interface PillowTakeover {
  striker: Actor;
  holder: Actor;
  contact: number;
}

/** At most one paired bonk, for a rank gain into a genuinely displaced incumbent's position. */
export function pillowTakeover(actors: readonly Actor[]): PillowTakeover | undefined {
  for (const holder of actors
    .filter(({ bumped }) => bumped)
    .sort((a, b) => a.fromSlot - b.fromSlot)) {
    const striker = actors.find(({ toSlot }) => toSlot === holder.fromSlot);
    if (striker?.climbsFromFront && (striker.fromSlot < 0 || striker.fromSlot > striker.toSlot)) {
      return { striker, holder, contact: holder.start };
    }
  }
  return undefined;
}

export function pillowMotion(age: number) {
  const takingAim = smooth((age + anticipation) / anticipation);
  const follow = smooth(age / release);
  return {
    visible: age >= -anticipation && age < release,
    wind: Math.sin(takingAim * Math.PI) * (1 - follow),
    follow,
    weight: smooth((age + anticipation) / 0.09) * smooth((release - age) / 0.14),
    squash: 1 - Math.max(0, 1 - Math.abs(age) / 0.12) * 0.53,
  };
}

function limb(root: Object3D, name: string): Object3D | undefined {
  return root.getObjectByName(name) ?? root.getObjectByName(name.replace(".", ""));
}

function pillowPaw(root: Object3D) {
  const candidates = ["UpperArm.L", "Forearm.L", "Hand.L"];
  const bones = candidates.flatMap((name) => {
    const node = limb(root, name);
    return node ? [{ node, authored: new Quaternion() }] : [];
  });
  const acting = apexActing(root);
  const hand = limb(root, "Hand.L");
  let affected = false;
  return {
    restore(): void {
      if (!affected) return;
      affected = false;
      for (const { node, authored } of bones) node.quaternion.copy(authored);
    },
    reach(wanted: Vector3, weight: number, world: Vector3): void {
      for (const { node, authored } of bones) authored.copy(node.quaternion);
      acting.left(wanted, weight);
      affected = true;
      if (hand) hand.getWorldPosition(world);
      else world.copy(wanted);
    },
  };
}

export function mountPodiumPillows(
  scene: Scene,
  beat: PillowTakeover,
  find: (actor: Actor) => Object3D | undefined,
) {
  const pillow = pillowMesh();
  const feathers = pillowFeathers(scene);
  pillow.root.visible = false;
  scene.add(pillow.root);
  const target = new Vector3();
  const offset = new Vector3();
  const grip = new Vector3();
  const hand = new Vector3();
  const burst = new Vector3();
  let paw: ReturnType<typeof pillowPaw> | undefined;
  const mark = beat.holder.from;
  if (mark) burst.set(mark[0] + 0.23, mark[1] + 0.64, mark[2] + 0.34);
  return {
    restore(): void {
      paw?.restore();
    },
    paint(t: number, reduced: boolean): void {
      const age = t - beat.contact;
      const acting = pillowMotion(age);
      const striker = find(beat.striker);
      pillow.root.visible = acting.visible && !reduced && striker !== undefined;
      feathers.update(reduced ? -1 : age, burst);
      if (!mark || !striker || !pillow.root.visible) return;
      paw ??= pillowPaw(striker);
      // Wind up above the near paw. At impact the pillow races back over the step toward
      // the incumbent, compresses, then drops while the winner clears the podium lip.
      target.set(
        mark[0] + 0.29 + 0.38 * acting.wind - 0.24 * acting.follow,
        mark[1] + 0.5 + 0.49 * acting.wind - 0.16 * acting.follow,
        mark[2] + 0.33 + 0.27 * acting.wind + 0.13 * acting.follow,
      );
      pillow.root.rotation.set(
        0.11 - acting.wind * 0.45 + acting.follow * 0.24,
        -0.37 + acting.wind * 0.56,
        -0.21 - acting.wind * 0.42 + acting.follow * 0.69,
      );
      pillow.root.scale
        .set(acting.squash < 0.8 ? 1.07 : 1, acting.squash < 0.8 ? 1.045 : 1, acting.squash)
        .multiplyScalar(0.55 + 0.45 * acting.weight);
      offset.set(0.25, 0.17, -0.13).applyQuaternion(pillow.root.quaternion);
      grip.copy(target).sub(offset);
      paw.reach(grip, acting.weight, hand);
      pillow.root.position.copy(hand).add(offset);
    },
    dispose(): void {
      paw?.restore();
      pillow.dispose();
      feathers.dispose();
    },
  };
}
