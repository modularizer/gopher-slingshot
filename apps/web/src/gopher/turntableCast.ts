/** Load actual wardrobe GLBs in front-first order without blocking the turntable. */
import { Group } from "three";
import { costumes } from "./costumes";
import { loadGopher, type GopherModel } from "./gopherModel";
import { wrapStop } from "./turntableMotion";
import { podiumHeight } from "./turntableArt";
import {
  nextTrick,
  reactionSeconds,
  turntableFrame,
  turntableBlink,
  type TurntableReaction,
} from "./turntableReactions";

export function castTurntable(
  slots: readonly Group[],
  current: () => number,
  changed: () => void,
  preloadRadius: () => number | undefined = () => undefined,
) {
  type Performer = {
    model: GopherModel;
    pivot: Group;
    act?: { kind: TurntableReaction; start: number };
    blinking?: boolean;
  };
  const balanceHeight = 0.44;
  const models = new Map<number, Performer>();
  const failures = new Set<number>();
  const pending = new Set<number>();
  let disposed = false;
  let spotlight = -1;
  let wobble = 0;
  let trickCount = 0;
  let started: number | undefined;

  function nextIndex(): number | undefined {
    const start = current();
    const order = [start];
    const radius = preloadRadius() ?? costumes.length - 1;
    for (let i = 1; i <= radius; i++) order.push(start + i, start - i);
    return order
      .map((index) => wrapStop(index, costumes.length))
      .find(
        (index) =>
          !models.has(index) && !pending.has(index) && !failures.has(index),
      );
  }

  async function load(index: number): Promise<void> {
    const costume = costumes[index];
    const slot = slots[index];
    if (!costume || !slot) return;
    pending.add(index);
    try {
      const model = await loadGopher(costume.id);
      if (disposed) {
        model.dispose();
        return;
      }
      const pivot = new Group();
      pivot.position.y = podiumHeight + balanceHeight;
      model.root.position.y = -balanceHeight;
      pivot.add(model.root);
      model.pose("Idle", (index % 7) / 8);
      models.set(index, { model, pivot });
      slot.add(pivot);
      changed();
    } catch (error) {
      if (disposed) return;
      failures.add(index);
      console.warn("Could not load turntable costume", costume.id, error);
      changed();
    } finally {
      pending.delete(index);
      pump();
    }
  }

  function pump(): void {
    if (disposed) return;
    while (pending.size < 2) {
      const next = nextIndex();
      if (next === undefined) return;
      void load(next);
    }
  }

  function begin(index: number, kind: TurntableReaction, now: number): void {
    const actor = models.get(index);
    if (actor) actor.act = { kind, start: now };
  }

  function updateFocus(
    front: number,
    settled: boolean,
    now: number,
    reduced: boolean,
  ): void {
    if (spotlight === front) return;
    if (spotlight >= 0 && !reduced) begin(spotlight, "sulk", now);
    spotlight = -1;
    if (!settled || !models.has(front)) return;
    spotlight = front;
    if (!reduced) begin(front, "celebrate", now);
  }

  function paint(actor: Performer, index: number, now: number): boolean {
    const { act, model, pivot } = actor;
    const wobbleNow = wobble * Math.sin(now / 126 + index * 0.83);
    pivot.rotation.set(wobble * 0.26, 0, wobbleNow);
    pivot.position.y = podiumHeight + balanceHeight;
    const blink = turntableBlink(index, (now - (started ?? now)) / 1000);
    const blinkChanged = blink !== undefined || actor.blinking === true;
    actor.blinking = blink !== undefined;
    if (!act) {
      if (blinkChanged) model.pose("Idle", 0.15, undefined, blink);
      return blinkChanged || Math.abs(wobble) > 0;
    }
    const phase = (now - act.start) / (reactionSeconds[act.kind] * 1000);
    if (phase >= 1) {
      delete actor.act;
      model.pose("Idle", 0.15, undefined, blink);
      return true;
    }
    const gesture = turntableFrame(act.kind, phase);
    const blend = Math.max(0, 1 - phase / 0.11, (phase - 0.85) / 0.15);
    model.pose(
      gesture.clip,
      gesture.frame,
      {
        clip: "Idle",
        progress: 0.15,
        weight: blend,
      },
      blink,
    );
    if (gesture.slump > 0) model.expressSulk(gesture.slump);
    pivot.position.y += gesture.hop;
    pivot.rotation.y = gesture.yaw;
    pivot.rotation.z += gesture.roll;
    return true;
  }

  return {
    pump,
    ready: (index: number): boolean => models.has(index),
    failed: (index: number): boolean => failures.has(index),
    count: (): number => models.size,
    detail(index: number, visible: boolean): void {
      const actor = models.get(index);
      if (actor) actor.pivot.visible = visible;
    },
    trick(index: number): void {
      if (!models.has(index)) return;
      begin(index, nextTrick(trickCount++), performance.now());
    },
    animate(
      front: number,
      now: number,
      turning: number,
      dt: number,
      settled: boolean,
      reduced: boolean,
    ): boolean {
      started ??= now;
      updateFocus(front, settled, now, reduced);
      const goal = reduced
        ? 0
        : Math.min(0.19, Math.max(-0.19, turning * 0.026));
      const previous = wobble;
      wobble += (goal - wobble) * (1 - Math.exp(-8 * dt));
      if (Math.abs(wobble) < 0.001 && !goal) wobble = 0;
      let dirty = previous !== wobble;
      for (const [index, actor] of models) {
        if (
          actor.pivot.visible &&
          actor.pivot.parent?.visible &&
          paint(actor, index, now)
        )
          dirty = true;
      }
      return dirty;
    },
    dispose(): void {
      disposed = true;
      models.forEach(({ model, pivot }) => {
        pivot.removeFromParent();
        model.dispose();
      });
      models.clear();
    },
  };
}
