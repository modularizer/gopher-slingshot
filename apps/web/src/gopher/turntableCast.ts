/** Load actual wardrobe GLBs in front-first order without blocking the turntable. */
import { playCue } from "../audio/gameAudio";
import { idleLobbyCameos, type LobbyCast } from "../sponsors/lobby/idleLobbyCameos";
import { Group, type Object3D } from "three";
import { costumes } from "./costumes";
import { loadGopher, type GopherModel } from "./gopherModel";
import { gameStageAsset, starterStageAsset } from "./stageAssets";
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

function stillEnough(settled: boolean, reduced: boolean, turning: number, shake: number): boolean {
  return settled && !reduced && Math.abs(shake) < 0.03 && Math.abs(turning) < 0.02;
}

export function castTurntable(
  slots: readonly Group[],
  changed: () => void,
  mayLoad: () => boolean,
  canvas?: HTMLCanvasElement,
  backdrop?: () => readonly Object3D[],
) {
  type Performer = {
    base: GopherModel;
    detail?: GopherModel;
    model: GopherModel;
    pivot: Group;
    act?: { kind: TurntableReaction; start: number };
    blinking?: boolean;
  };
  let cameos: ReturnType<typeof idleLobbyCameos>;
  const balanceHeight = 0.44;
  const models = new Map<number, Performer>();
  const failures = new Set<number>();
  const detailFailures = new Set<number>();
  const fetching = new Set<number>();
  let detailWindow: readonly number[] = [];
  let detailPending = false;
  let compact = false;
  let disposed = false;
  let spotlight = -1;
  let wobble = 0;
  let handheldWobble = 0;
  let trickCount = 0;
  let started: number | undefined;

  function sit(model: GopherModel): void {
    model.root.position.y = -balanceHeight;
    model.pose("Idle", 0.15);
  }

  function enroll(index: number, model: GopherModel, slot: Group): void {
    if (disposed) {
      model.dispose();
      return;
    }
    const pivot = new Group();
    pivot.visible = false;
    pivot.position.y = podiumHeight + balanceHeight;
    sit(model);
    pivot.add(model.root);
    models.set(index, { base: model, model, pivot });
    slot.add(pivot);
  }

  function downgrade(actor: Performer): void {
    if (!actor.detail) return;
    actor.detail.root.removeFromParent();
    actor.detail.dispose();
    delete actor.detail;
    actor.pivot.add(actor.base.root);
    actor.model = actor.base;
  }

  async function loadStarter(index: number): Promise<void> {
    const costume = costumes[index];
    const slot = slots[index];
    if (!costume || !slot) return;
    fetching.add(index);
    try {
      enroll(index, await loadGopher(costume.id, starterStageAsset, true), slot);
    } catch (error) {
      failures.add(index);
      if (!disposed) console.debug("Starter costume unavailable", costume.id, error);
    } finally {
      fetching.delete(index);
      if (!disposed) changed();
    }
  }

  function startStarters(priority: readonly number[]): void {
    if (disposed || !mayLoad()) return;
    for (const index of priority) {
      if (fetching.size >= 3) return;
      if (!models.has(index) && !fetching.has(index) && !failures.has(index))
        void loadStarter(index);
    }
  }

  async function upgrade(index: number, actor: Performer): Promise<void> {
    const costume = costumes[index];
    if (!costume) return;
    const source = compact;
    if (compact && costume.id === "classic") return;
    detailPending = true;
    try {
      const model = await loadGopher(
        costume.id,
        source ? compactWardrobeAsset : gameStageAsset,
        true,
      );
      installDetail(index, model, actor, source);
    } catch (error) {
      if (compact === source) detailFailures.add(index);
      if (!disposed) console.debug("Detailed costume unavailable", costume.id, error);
    } finally {
      detailPending = false;
      if (!disposed) changed();
    }
  }

  function installDetail(
    index: number,
    model: GopherModel,
    actor: Performer,
    source: boolean,
  ): void {
    if (disposed || compact !== source || !detailWindow.includes(index)) {
      model.dispose();
      return;
    }
    sit(model);
    actor.base.root.removeFromParent();
    actor.detail = actor.model = model;
    actor.pivot.add(model.root);
  }

  function isDetailed(index: number): boolean {
    return (
      models.has(index) &&
      (models.get(index)?.detail !== undefined || (compact && costumes[index]?.id === "classic"))
    );
  }

  function keepDetail(
    indices: readonly number[],
    visible: readonly number[],
    nextCompact: boolean,
  ): void {
    detailWindow = indices;
    for (const [id, actor] of models) {
      if (compact !== nextCompact || (!indices.includes(id) && !visible.includes(id)))
        downgrade(actor);
    }
    if (compact !== nextCompact) detailFailures.clear();
    compact = nextCompact;
  }

  function pumpDetail(): void {
    if (disposed || detailPending || !mayLoad()) return;
    for (const index of detailWindow) {
      const actor = models.get(index);
      if (actor && !isDetailed(index) && !detailFailures.has(index)) {
        void upgrade(index, actor);
        return;
      }
    }
  }

  let hasFocused = false;
  let quietUntil = 0;
  function begin(index: number, kind: TurntableReaction, now: number): void {
    const actor = models.get(index);
    if (!actor) return;
    actor.act = { kind, start: now };
    const id = {
      celebrate: "spotlight_in",
      sulk: "spotlight_out",
      jump: "trick_jump",
      twist: "trick_twist",
      roll: "trick_roll",
    } as const;
    if (hasFocused || (kind !== "celebrate" && kind !== "sulk"))
      playCue(id[kind], { profile: index, gain: 0.38 });
  }

  function updateFocus(front: number, settled: boolean, now: number, reduced: boolean): void {
    if (spotlight === front) return;
    if (spotlight >= 0 && !reduced) begin(spotlight, "sulk", now);
    spotlight = -1;
    if (!settled || !models.has(front)) return;
    spotlight = front;
    if (!reduced) begin(front, "celebrate", now);
    hasFocused = true;
  }

  function poseReaction(
    model: GopherModel,
    gesture: ReturnType<typeof turntableFrame>,
    blend: number,
    blink: number | undefined,
    hasFullRig: boolean,
  ): void {
    // Compact bodies contain Idle/Blink only. The pivot still performs the reaction.
    if (compact || !hasFullRig) model.pose("Idle", 0.15, undefined, blink);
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
    // Shake shifts the cast, not the stage; vary each gopher's response slightly.
    const shake = handheldWobble * (0.76 + 0.24 * Math.sin(index * 2.39));
    pivot.rotation.set(wobble * 0.26 + shake * 0.3, 0, wobbleNow + shake);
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
    poseReaction(model, gesture, blend, blink, actor.detail !== undefined);
    if (gesture.slump > 0) model.expressSulk(gesture.slump);
    pivot.position.y += gesture.hop;
    pivot.rotation.y = gesture.yaw;
    pivot.rotation.z += gesture.roll;
    return true;
  }

  function updateSpinWobble(turning: number, dt: number, reduced: boolean): boolean {
    const goal = reduced ? 0 : Math.min(0.19, Math.max(-0.19, turning * 0.026));
    const previous = wobble;
    wobble += (goal - wobble) * (1 - Math.exp(-8 * dt));
    if (Math.abs(wobble) < 0.001 && !goal) wobble = 0;
    return previous !== wobble;
  }

  function updateHandheldWobble(shake: number, reduced: boolean): boolean {
    const previous = handheldWobble;
    handheldWobble = reduced ? 0 : shake;
    const now = performance.now();
    if (now >= quietUntil && Math.abs(handheldWobble) > 0.05) {
      const sustained = Math.abs(handheldWobble) > 0.095;
      playCue(sustained ? "wobble_sustain" : "wobble_jolt", {
        profile: Math.max(0, spotlight),
        text: sustained ? "Walowalo!" : "Walo!",
        gain: 0.33,
      });
    }
    if (Math.abs(handheldWobble) > 0.025) quietUntil = now + 520;
    return previous !== handheldWobble;
  }

  function cameoPair(front: number): GopherModel | undefined {
    const count = slots.length;
    for (const index of [(front + 1) % count, (front + count - 1) % count]) {
      const rival = models.get(index);
      if (rival?.pivot.visible && !rival.act) return rival.model;
    }
    return undefined;
  }

  function namedBackground(
    id: string,
    front: number,
    visible: readonly GopherModel[],
  ): GopherModel | undefined {
    const index = costumes.findIndex((costume) => costume.id === id);
    const engineer = models.get(index)?.model;
    return index !== front && engineer && visible.includes(engineer) ? engineer : undefined;
  }
  function cameoCast(front: number): LobbyCast | undefined {
    if (detailPending || fetching.size) return undefined;
    const stage = slots[0]?.parent;
    if (!stage) return undefined;
    const actors = slots.flatMap((slot, index) => {
      const actor = models.get(index);
      return slot.visible && actor?.pivot.visible && !actor.act ? [actor.model] : [];
    });
    if (actors.length < 3) return undefined;
    const pitActor = namedBackground("engineer", front, actors);
    const pilot = namedBackground("pilot", front, actors);
    const viking = namedBackground("viking", front, actors);
    return { stage, actors, silhouettes: backdrop?.() ?? [], pitActor, pilot, viking };
  }

  function drawCameo(front: number, now: number, quiet: boolean): boolean {
    if (!canvas?.closest("[data-lobby-placements]")) return false;
    cameos ??= idleLobbyCameos(changed, mayLoad, canvas);
    if (!cameos) return false;
    const star = models.get(front);
    if (!quiet || star?.act) return cameos.frame(now, undefined);
    return cameos.frame(now, star?.model, cameoPair(front), () => cameoCast(front));
  }

  return {
    startStarters,
    keepDetail,
    pumpDetail,
    isDetailed,
    hasAll: (indices: readonly number[]): boolean => indices.every((index) => models.has(index)),
    anyFailed: (indices: readonly number[]): boolean =>
      indices.some((index) => failures.has(index)),
    count: (): number => models.size,
    show(index: number, visible: boolean, scale = 1): boolean {
      const actor = models.get(index);
      if (!actor) return false;
      actor.pivot.visible = visible;
      actor.model.root.scale.setScalar(scale);
      return visible;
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
      shake: number,
    ): boolean {
      started ??= now;
      updateFocus(front, settled, now, reduced);
      let dirty = updateHandheldWobble(shake, reduced);
      if (updateSpinWobble(turning, dt, reduced)) dirty = true;
      for (const [index, actor] of models) {
        if (actor.pivot.visible && actor.pivot.parent?.visible && paint(actor, index, now, reduced))
          dirty = true;
      }
      const cameoDraw = drawCameo(front, now, stillEnough(settled, reduced, turning, shake));
      return dirty || cameoDraw;
    },
    dispose(): void {
      cameos?.dispose();
      disposed = true;
      for (const actor of models.values()) {
        actor.pivot.removeFromParent();
        actor.detail?.dispose();
        actor.base.dispose();
      }
      models.clear();
    },
  };
}
