/** Prop and particle layer for two existing wardrobe characters: no new actor, camera or renderer. */
import type { Object3D } from "three";
import { Group, MathUtils, Vector3 } from "three";
import { disposeTurntableArt } from "../../../gopher/disposeTurntableArt";
import { makeFightBurst } from "./fightBurst";
import { makeFightProp } from "./fightProps";
import { contactBeat, releaseBeat, type FightKind } from "./fightTiming";

export { fightPose, type FightKind } from "./fightTiming";

type Sequence = {
  kind: FightKind;
  prop: Group;
  burst: ReturnType<typeof makeFightBurst>;
  hand?: Object3D;
};

export function createPlayFight(parent: Object3D) {
  const layer = new Group();
  layer.name = "Wardrobe play fight";
  parent.add(layer);
  const start = new Vector3();
  const finish = new Vector3();
  const away = new Vector3();
  const source = new Vector3();
  const rival = new Vector3();
  const scratch = new Vector3();
  let current: Sequence | undefined;
  let released = false;
  let hit = false;
  let previous = -1;

  function localPosition(node: Object3D, buffer: Vector3): Vector3 {
    return layer.worldToLocal(node.getWorldPosition(buffer));
  }

  function clear(): void {
    if (!current) return;
    current.burst.dispose();
    current.prop.removeFromParent();
    disposeTurntableArt(current.prop);
    current = undefined;
  }

  function activate(kind: FightKind, actor: Object3D, receiver: Object3D): Sequence {
    clear();
    const main = makeFightProp(kind);
    const burst = makeFightBurst(kind);
    localPosition(receiver, rival);
    const paws = [actor.getObjectByName("Hand.L"), actor.getObjectByName("Hand.R")].filter(
      (paw): paw is Object3D => paw !== undefined,
    );
    const hand = paws.sort(
      (a, b) =>
        localPosition(a, scratch).distanceToSquared(rival) -
        localPosition(b, scratch).distanceToSquared(rival),
    )[0];
    current = hand ? { kind, prop: main, burst, hand } : { kind, prop: main, burst };
    layer.add(main, burst.root);
    hit = released = false;
    return current;
  }

  function sampleLaunch(sequence: Sequence, actor: Object3D, progress: number): void {
    const windup = MathUtils.smoothstep(progress, 0.13, releaseBeat);
    localPosition(sequence.hand ?? actor, start);
    start.addScaledVector(away, 0.11 + 0.09 * windup);
    start.y += (sequence.hand ? 0.04 : 0.52) + 0.22 * windup;
    start.z += 0.1;
  }

  function sampleHit(receiver: Object3D, kind: FightKind): void {
    const head = receiver.getObjectByName("Head");
    localPosition(head ?? receiver, finish);
    finish.addScaledVector(away, -0.19);
    // Snowball sneaks over a ducking gopher; the blue and cream burst still show beside the head.
    finish.y += (head ? 0.14 : 0.79) + (kind === "snowball" ? 0.18 : 0);
    finish.z += 0.11;
  }

  function flight(sequence: Sequence, progress: number): void {
    const { prop, burst, kind } = sequence;
    const travelling = MathUtils.clamp(
      (progress - releaseBeat) / (contactBeat - releaseBeat),
      0,
      1,
    );
    const air = Math.sin(Math.PI * travelling);
    prop.position.copy(start).lerp(finish, travelling);
    prop.position.y += (kind === "pillow" ? 0.29 : 0.25) * air;
    prop.position.z += 0.06 * air;
    const spin = travelling * Math.PI * 2;
    prop.rotation.set(
      kind === "food" ? 0.82 + spin * 0.94 : 0.18 + spin * 0.5,
      -0.45 + spin * 0.81,
      0.18 * away.x + spin * 0.79,
    );
    const scale = 0.001 + MathUtils.smoothstep(progress, 0.018, 0.16) * (1 + 0.07 * air);
    prop.scale.setScalar(scale);
    prop.visible = progress > 0.018 && progress < contactBeat;
    burst.show((progress - contactBeat) / 0.42, finish, away);
  }

  return {
    update(kind: FightKind, progress: number, actor: Object3D, receiver: Object3D): void {
      const restart = progress < previous;
      const sequence =
        !current || current.kind !== kind || restart ? activate(kind, actor, receiver) : current;
      previous = progress;
      layer.visible = true;
      localPosition(actor, source);
      localPosition(receiver, rival);
      away.copy(rival).sub(source).setY(0).normalize();
      if (!released) {
        sampleLaunch(sequence, actor, progress);
        released = progress >= releaseBeat;
      }
      if (!hit) {
        sampleHit(receiver, kind);
        hit = progress >= contactBeat;
      }
      flight(sequence, progress);
    },
    hide(): void {
      layer.visible = false;
      previous = -1;
      clear();
    },
    dispose(): void {
      clear();
      layer.removeFromParent();
    },
  };
}
