/** One physical raid on the actual podium: pickpocket, hand-offs and a quick getaway. */
import {
  Group,
  Quaternion,
  Vector3,
  type Object3D,
  type OrthographicCamera,
  type Scene,
} from "three";
import { playCue, warmAudio } from "../audio/gameAudio";
import type { RobinHoodRaid } from "../robinHoodRaid";
import { apexActing } from "../sponsors/apex/apexActing";
import { disposeTurntableArt } from "./disposeTurntableArt";
import type { GopherModel } from "./gopherModel";
import { marks, type Actor } from "./podiumChoreography";
import { robinHoodSet } from "./robinHoodSet";

const sneakEnd = 1.24;
const stealAt = 1.7;
const stealEnd = 2.48;
const handoffAt = 2.85;
const handoffWindow = 2.14;
const duration = 6.22;
const floor = 0.083;
const smooth = (a: number, b: number, t: number) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const pulse = (a: number, b: number, c: number, t: number) => smooth(a, b, t) - smooth(b, c, t);

/** A brief push-in on the theft, then back out before the recipients catch their coins. */
export function focusPodiumRaid(camera: OrthographicCamera, t: number) {
  const focus = pulse(0.67, 1.64, 2.96, t);
  const zoom = 1 + 0.24 * focus;
  if (Math.abs(camera.zoom - zoom) < 0.0001) return;
  camera.zoom = zoom;
  camera.lookAt(-0.19 * focus, 0.96 + 0.32 * focus, 0.16);
  camera.updateProjectionMatrix();
}

type FindActor = (actor: Actor) => GopherModel | undefined;

/** Exact podium recipients receive a hand-off; coins bound for other players go into the wings. */
export function mountRobinHood(
  scene: Scene,
  raid: RobinHoodRaid,
  cast: readonly Actor[],
  findActor: FindActor,
  robin: GopherModel,
) {
  const donor = cast.find(({ person, toSlot }) => person.id === raid.donor && toSlot === 0);
  const leadActor = donor && findActor(donor);
  if (!leadActor) return;
  const lead = leadActor;
  const slots = new Map(cast.filter(({ toSlot }) => toSlot > 0).map((a) => [a.person.id, a]));
  const receiverAt = Math.min(0.79, handoffWindow / raid.recipients.length);
  const art = robinHoodSet(raid.each * raid.recipients.length);
  const actor = robin.root;
  const body = new Group();
  body.add(actor);
  actor.scale.setScalar(0.88);
  actor.add(art.costume, art.hat);
  scene.add(body, art.root);
  const hands = apexActing(actor);
  const reactions = new Map<GopherModel, ReturnType<typeof apexActing>>();
  const donorReaction = apexActing(lead.root);
  const head = actor.getObjectByName("Head");
  const q = new Quaternion();
  const qRoot = new Quaternion();
  const qBind = new Quaternion();
  const look = new Vector3();
  const pocket = new Vector3();
  const grip = new Vector3();
  const from = new Vector3();
  const target = new Vector3();
  const path = new Vector3();
  const hatAnchor = new Vector3(-0.006, 0.19, 0.027);
  const fittedHat = new Vector3();
  const wings = [-2.38, 2.38];
  const reached = new Set<number>();
  let grabbed = false;
  let startled = false;
  robin.pose("Idle", 0.15);
  if (head) head.getWorldQuaternion(qBind).invert();
  warmAudio(["draw", "costume_claim", "compass_confirm", "podium_bumped"]);

  function pocketPoint(root: Object3D) {
    return root.localToWorld(pocket.set(-0.27, 0.38, 0.16));
  }

  function faceHat() {
    if (!head) return;
    actor.worldToLocal(head.getWorldPosition(look));
    actor.getWorldQuaternion(qRoot).invert();
    head.getWorldQuaternion(q).premultiply(qRoot).multiply(qBind);
    art.hat.position.copy(look).add(fittedHat.copy(hatAnchor).applyQuaternion(q));
    art.hat.quaternion.copy(q);
  }

  function approach(t: number) {
    const entering = smooth(0, sneakEnd, t);
    const reach = pulse(sneakEnd, stealAt, stealEnd, t);
    const retreat = smooth(5.08, duration, t);
    const cross = pulse(2.7, 3.82, 5.21, t);
    const climb = smooth(0.66, 1.49, t) - smooth(2.26, 2.89, t);
    const scurry = 1 - smooth(0.82, 1.27, t) + smooth(5, 5.94, t);
    body.position.set(
      -2.74 + 2.18 * entering + 0.9 * cross - 2.29 * retreat,
      floor + climb * 1.01 + Math.abs(Math.sin(t * 18)) * 0.038 * scurry,
      0.92 - 0.64 * climb + 0.27 * Math.sin(cross * Math.PI),
    );
    body.rotation.set(
      0.21 * reach,
      1.18 - entering * 0.8 + cross * 0.21 - retreat * 1.92,
      0.13 * reach,
    );
    robin.pose("Idle", 0.16 + Math.sin(t * 8) * 0.12 * scurry);
    hands.look(reach > 0.2 ? pocketPoint(lead.root) : look.set(0.1, 1.05, 3), 0.7);
    grip.set(-0.15, 0.61, 0.27);
    body.localToWorld(grip);
    const draw = smooth(1.6, 2.25, t);
    art.purse.position.copy(pocketPoint(lead.root)).lerp(grip, draw);
    art.purse.scale.setScalar(0.58);
    art.purse.rotation.z = draw * -0.38;
    hands.left(art.purse.position, (0.7 + 0.26 * reach) * smooth(0.78, 1.42, t));
    const surprise = pulse(1.74, 2.25, 3.13, t);
    donorReaction.right(pocket, surprise * 0.88);
    donorReaction.look(body.position, surprise * 0.8);
    donorReaction.mouth(surprise * 0.53);
    faceHat();
  }

  function receiver(id: string, index: number, start: number, t: number) {
    const slot = slots.get(id);
    const recipient = slot && findActor(slot);
    if (!slot || !recipient) return target.set(wings[index % 2] ?? -2.38, 0.69, 1.18);
    const accepting = pulse(start - 0.12, start + 0.37, start + 0.78, t);
    const mark = marks[slot.toSlot];
    if (!mark) return target.set(0, 0.7, 1);
    target.set(mark[0] * 0.92, mark[1] + 0.43, mark[2] + 0.35);
    const animation = reactions.get(recipient) ?? apexActing(recipient.root);
    reactions.set(recipient, animation);
    animation.right(target, accepting * 0.9);
    animation.look(body.position, accepting * 0.64);
    animation.mouth(accepting * 0.34);
    return target;
  }

  function offerCoins(t: number, audible: boolean) {
    art.coins.forEach((coin, i) => {
      const index = Math.floor(i / raid.each);
      const id = raid.recipients[index];
      if (!id) return;
      const start = handoffAt + index * receiverAt + (i % raid.each) * 0.095;
      const end = start + 0.62;
      const u = smooth(start, end, t);
      coin.visible = t >= start && t < end + 0.18;
      if (!coin.visible) return;
      const dest = receiver(id, index, start, t);
      from.copy(art.purse.position).add(path.set(0.02 + (i % raid.each) * 0.06, 0.12, 0.11));
      coin.position.copy(from).lerp(dest, u);
      coin.position.y += Math.sin(Math.PI * u) * (slots.has(id) ? 0.18 : 0.42);
      const flash = Math.sin(Math.PI * u);
      coin.scale.setScalar(1.14 + flash * 0.24);
      coin.rotation.set(0.15 + u * 4.5, 0.4 + u * 6.3, u * 0.9);
      if (t >= end && i % raid.each === 0 && !reached.has(index)) {
        reached.add(index);
        if (audible && index < 5) playCue("compass_confirm", { gain: 0.34, profile: i + 3 });
      }
    });
  }

  function paint(t: number, reduced: boolean, audible: boolean) {
    const visible = !reduced && t >= 0 && t < duration;
    body.visible = visible;
    art.root.visible = visible;
    if (!visible) return;
    approach(t);
    offerCoins(t, audible);
    if (t >= 1.66 && !grabbed) {
      grabbed = true;
      if (audible) playCue("costume_claim", { gain: 0.41 });
    }
    if (t >= 2.33 && !startled) {
      startled = true;
      if (audible) playCue("podium_bumped", { gain: 0.31 });
    }
  }
  return {
    duration,
    paint,
    dispose() {
      art.hat.removeFromParent();
      art.costume.removeFromParent();
      disposeTurntableArt(art.hat);
      disposeTurntableArt(art.costume);
      disposeTurntableArt(art.root);
      scene.remove(art.root, body);
      robin.dispose();
    },
  };
}
