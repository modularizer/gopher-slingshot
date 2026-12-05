/** Load actual wardrobe GLBs in front-first order without blocking the turntable. */
import { Group } from "three";
import { costumes } from "./costumes";
import { loadGopher, type GopherModel } from "./gopherModel";
import { gameStageAsset } from "./stageAssets";
import { turntableDetailWindow } from "./turntableMotion";
import { podiumHeight } from "./turntableArt";
import {
  nextTrick,
  nextTurntableBlinkMs,
  reactionSeconds,
  turntableFrame,
  turntableBlink,
  type TurntableReaction,
} from "./turntableReactions";

// Both detail tiers share the authored skeleton; handhelds keep the 274 KB body
// under upgraded individual outfits rather than downloading the 14 MB desktop rig.
function compactWardrobeAsset(path: string): string {
  return gameStageAsset(path === "gopher/classic.glb" ? "wardrobe-starter/classic.glb" : path);
}

export function castTurntable(
  slots: readonly Group[],
  changed: () => void,
  mayLoad: () => boolean,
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
  let window: readonly number[] = [];
  let pending = false;
  let compact = false;
  let disposed = false;
  let spotlight = -1;
  let wobble = 0;
  let trickCount = 0;
  let started: number | undefined;

  function remove(index: number, actor: Performer): void {
    actor.pivot.removeFromParent();
    actor.model.dispose();
    models.delete(index);
  }

  function retain(index: number, model: GopherModel, slot: Group, compactSource: boolean): void {
    if (disposed || !window.includes(index) || compact !== compactSource) {
      model.dispose();
      return;
    }
    const pivot = new Group();
    pivot.visible = false; // Reveal only after the current motion settles.
    pivot.position.y = podiumHeight + balanceHeight;
    model.root.position.y = -balanceHeight;
    pivot.add(model.root);
    model.pose("Idle", (index % 7) / 8);
    models.set(index, { model, pivot });
    slot.add(pivot);
    changed();
  }

  async function load(index: number): Promise<void> {
    const costume = costumes[index];
    const slot = slots[index];
    if (!costume || !slot) return;
    pending = true;
    const compactSource = compact;
    const asset = compactSource ? compactWardrobeAsset : gameStageAsset;
    try {
      retain(index, await loadGopher(costume.id, asset, true), slot, compactSource);
    } catch (error) {
      if (disposed) return;
      failures.add(index);
      console.warn("Could not load turntable costume", costume.id, error);
      changed();
    } finally {
      pending = false;
      changed(); // Queue the next costume after painting the winner.
    }
  }

  function pump(): void {
    if (disposed || pending || !mayLoad()) return;
    const next = window.find((index) => !models.has(index) && !failures.has(index));
    if (next !== undefined) void load(next);
  }

  function keepWindow(index: number, radius: number, nextCompact: boolean): void {
    window = turntableDetailWindow(index, costumes.length, radius);
    for (const [id, actor] of models) {
      if (compact !== nextCompact || !window.includes(id)) remove(id, actor);
    }
    if (compact !== nextCompact) failures.clear();
    compact = nextCompact;
  }

  function begin(index: number, kind: TurntableReaction, now: number): void {
    const actor = models.get(index);
    if (actor) actor.act = { kind, start: now };
  }

  function updateFocus(front: number, settled: boolean, now: number, reduced: boolean): void {
    if (spotlight === front) return;
    if (spotlight >= 0 && !reduced) begin(spotlight, "sulk", now);
    spotlight = -1;
    if (!settled || !models.has(front)) return;
    spotlight = front;
    if (!reduced) begin(front, "celebrate", now);
  }

  function poseReaction(
    model: GopherModel,
    gesture: ReturnType<typeof turntableFrame>,
    blend: number,
    blink: number | undefined,
  ): void {
    // Compact bodies contain Idle/Blink only. The pivot still performs the reaction.
    if (compact) model.pose("Idle", 0.15, undefined, blink);
    else
      model.pose(
        gesture.clip,
        gesture.frame,
        { clip: "Idle", progress: 0.15, weight: blend },
        blink,
      );
  }

  function paint(actor: Performer, index: number, now: number, reduced: boolean): boolean {
    const { act, model, pivot } = actor;
    const wobbleNow = wobble * Math.sin(now / 126 + index * 0.83);
    pivot.rotation.set(wobble * 0.26, 0, wobbleNow);
    pivot.position.y = podiumHeight + balanceHeight;
    const blink = reduced ? undefined : turntableBlink(index, (now - (started ?? now)) / 1000);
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
    poseReaction(model, gesture, blend, blink);
    if (gesture.slump > 0) model.expressSulk(gesture.slump);
    pivot.position.y += gesture.hop;
    pivot.rotation.y = gesture.yaw;
    pivot.rotation.z += gesture.roll;
    return true;
  }

  return {
    pump,
    keepWindow,
    ready: (index: number): boolean => models.has(index),
    failed: (index: number): boolean => failures.has(index),
    count: (): number => models.size,
    detail(index: number, visible: boolean, moving: boolean): boolean {
      const actor = models.get(index);
      if (!actor) return false;
      actor.pivot.visible = visible && (!moving || actor.pivot.visible);
      return actor.pivot.visible;
    },
    blinkWakeMs(now: number, reduced: boolean): number | undefined {
      if (reduced) return undefined;
      const elapsed = (now - (started ?? now)) / 1000;
      const delays = [...models.entries()].flatMap(([index, { pivot }]) =>
        pivot.visible && pivot.parent?.visible ? [nextTurntableBlinkMs(index, elapsed)] : [],
      );
      return delays.length ? Math.min(...delays) : undefined;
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
      const goal = reduced ? 0 : Math.min(0.19, Math.max(-0.19, turning * 0.026));
      const previous = wobble;
      wobble += (goal - wobble) * (1 - Math.exp(-8 * dt));
      if (Math.abs(wobble) < 0.001 && !goal) wobble = 0;
      let dirty = previous !== wobble;
      for (const [index, actor] of models) {
        if (actor.pivot.visible && actor.pivot.parent?.visible && paint(actor, index, now, reduced))
          dirty = true;
      }
      return dirty;
    },
    dispose(): void {
      disposed = true;
      for (const [index, actor] of models) remove(index, actor);
    },
  };
}
