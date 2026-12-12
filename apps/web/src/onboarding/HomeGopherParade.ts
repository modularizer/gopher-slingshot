/** The landing wardrobe takes turns onstage without retaining all the decoded outfits. */
import { playCue } from "../audio/gameAudio";
import type { Scene } from "three";
import { backgroundAssetPolicy } from "../backgroundAssetPolicy";
import { standardCostumes as costumes } from "../gopher/costumes";
import { loadGopher, type GopherModel } from "../gopher/gopherModel";
import { starterStageAsset } from "../gopher/stageAssets";

import { homeCostumeIndex, type CostumeDirection as Direction } from "./homeCostumeNavigation";
const enterMs = 1_210;
const gapMs = 2_650;
const contact = 0.44;
const tricks = [
  { hops: 1, vault: 0.065, spin: 0, tumble: 0 },
  { hops: 2, vault: 0.155, spin: 0, tumble: 0.18 },
  { hops: 2, vault: 0.092, spin: 0.8, tumble: 0 },
  { hops: 1, vault: 0.15, spin: Math.PI * 2, tumble: 0 },
  { hops: 3, vault: 0.18, spin: 0.24, tumble: 0.48 },
] as const;
const clamp = (n: number): number => Math.max(0, Math.min(1, n));
const ease = (n: number): number => n * n * (3 - 2 * n);

export function nextHomeCostume(index: number, shown: ReadonlySet<number>): number | undefined {
  for (let step = 0; step < costumes.length; step++) {
    index = homeCostumeIndex(index, 1);
    if (!shown.has(index)) return index;
  }
  return undefined;
}

/** Vary entrances and victory tricks without moving the shoulder-check out of sync. */
export function paradeBeat(beat: number, elapsed: number, side?: Direction) {
  const progress = clamp(elapsed / enterMs);
  const turn = side ?? (beat % 2 === 0 ? 1 : -1);
  const trick = tricks[beat % tricks.length] ?? tricks[0];
  const approach = ease(clamp(progress / contact));
  const settle = ease(clamp((progress - contact) / (1 - contact)));
  const exit = clamp((progress - contact) / 0.46);
  const skid = 1 - (1 - exit) ** 2;
  const step = Math.sin(approach * Math.PI * 2 * trick.hops);
  const vault = Math.sin(settle * Math.PI);
  return {
    progress,
    width: Math.sin(Math.PI * progress) ** 1.6,
    entrantX: turn * (1.65 - 1.17 * approach - 0.48 * settle),
    entrantY: Math.abs(step) * 0.072 + vault * trick.vault,
    entrantYaw: turn * (-(1 - settle) * 0.86 + step * 0.12 + settle * trick.spin),
    entrantLean: turn * ((approach - settle) * 0.27 + vault * trick.tumble),
    exitX: -turn * (1.55 * skid),
    exitY: Math.sin(exit * Math.PI) * 0.16,
    exitLean: -turn * (0.7 * skid + Math.sin(exit * Math.PI) * 0.24),
    exitYaw: -turn * skid * 0.82,
  };
}

interface Options {
  canvas: HTMLCanvasElement;
  scene: Scene;
  visible: () => boolean;
  wake: () => void;
  promote: (model: GopherModel, costume: string) => void;
  frameWidth: (amount: number) => void;
}
type Stop = { index: number; side?: Direction; manual?: true };
type Actor = Stop & { model: GopherModel; costume: string; began?: number };

/** Only the current and incoming clones are live; fast swipes coalesce to the requested spot. */
export function mountHomeParade({ canvas, scene, visible, wake, promote, frameWidth }: Options) {
  let index = 0;
  let timer: number | undefined;
  let loading: Stop | undefined;
  let pending: Stop | undefined;
  let incoming: Actor | undefined;
  let disposed = false;
  let started = false;
  let pausedAt: number | undefined;
  let restUntil = 0;
  const shown = new Set([0]);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const allowed = (): boolean =>
    !disposed && visible() && !motion.matches && backgroundAssetPolicy() === "full";

  function cancelTimer(): void {
    window.clearTimeout(timer);
    timer = undefined;
  }

  function cleanIncoming(): void {
    incoming?.model.root.removeFromParent();
    incoming?.model.dispose();
    incoming = undefined;
    delete canvas.dataset.homeEntrance;
    frameWidth(0);
    wake();
  }

  function rotate(): void {
    const next = nextHomeCostume(index, shown);
    if (next === undefined) return;
    void preload({ index: next });
  }

  function schedule(): void {
    if (!started || !allowed() || timer !== undefined || incoming || loading) return;
    if (pending) {
      const stop = pending;
      pending = undefined;
      if (stop.index !== index) {
        void preload(stop);
        return;
      }
    }
    if (shown.size >= costumes.length) return;
    timer = window.setTimeout(
      () => {
        timer = undefined;
        if (allowed()) rotate();
      },
      Math.max(gapMs, restUntil - performance.now()),
    );
  }

  function nextOnScreen(stop: Stop): Stop | undefined {
    if (!allowed() || stop.index === index) return undefined;
    if (!pending) return stop;
    if (pending.index !== stop.index) return undefined;
    const accepted = pending;
    pending = undefined;
    return accepted;
  }

  function browseFrom(): number {
    if (pending) return pending.index;
    if (incoming?.manual || incoming?.began !== undefined) return incoming.index;
    if (loading?.manual) return loading.index;
    return index;
  }

  async function preload(stop: Stop): Promise<void> {
    const costume = costumes[stop.index]?.id;
    if (!costume) return;
    loading = stop;
    try {
      const model = await loadGopher(costume, starterStageAsset, true);
      const onScreen = nextOnScreen(stop);
      if (!onScreen) {
        model.dispose();
        return;
      }
      incoming = { ...onScreen, model, costume };
      model.pose("Idle", 0.15);
      model.root.visible = false;
      scene.add(model.root);
      wake();
    } catch {
      // A failed speculative outfit must not stop the rest of the parade. Manual browsing retries.
      if (!disposed && !stop.manual) shown.add(stop.index);
    } finally {
      loading = undefined;
      schedule();
    }
  }

  function visibility(): void {
    cancelTimer();
    if (motion.matches) cleanIncoming();
    if (document.hidden) {
      pausedAt = performance.now();
      return;
    }
    if (pausedAt !== undefined && incoming?.began !== undefined)
      incoming.began += performance.now() - pausedAt;
    pausedAt = undefined;
    schedule();
  }
  document.addEventListener("visibilitychange", visibility);
  motion.addEventListener("change", visibility);

  function finish(actor: Actor): void {
    incoming = undefined;
    actor.model.root.position.set(0, 0, 0);
    actor.model.root.rotation.set(0, 0, 0);
    canvas.dataset.homeActor = actor.costume;
    delete canvas.dataset.homeEntrance;
    index = actor.index;
    shown.add(index);
    promote(actor.model, actor.costume);
    schedule();
  }

  return {
    ready(): void {
      canvas.dataset.homeActor = "classic";
      started = true;
      schedule();
    },
    step(by: Direction): void {
      if (!allowed()) return;
      pending = { index: homeCostumeIndex(browseFrom(), by), side: by, manual: true };
      restUntil = performance.now() + 9_000;
      cancelTimer();
      if (incoming?.began === undefined) cleanIncoming();
      schedule();
    },
    frame(outgoing: GopherModel, now: number, busy: boolean): boolean {
      const actor = incoming;
      if (!actor || !allowed()) return false;
      if (actor.began === undefined) {
        if (busy && !actor.manual) return false;
        actor.began = now;
        canvas.dataset.homeEntrance = actor.costume;
        if (actor.manual) playCue("parade_arrive", { profile: actor.index, gain: 0.27 });
      }
      const pose = paradeBeat(actor.index - 1 + costumes.length, now - actor.began, actor.side);
      frameWidth(pose.width);
      actor.model.root.visible = true;
      actor.model.root.position.set(pose.entrantX, pose.entrantY, 0.045);
      actor.model.root.rotation.set(0, pose.entrantYaw, pose.entrantLean);
      outgoing.root.position.x += pose.exitX;
      outgoing.root.position.y += pose.exitY;
      outgoing.root.rotation.z += pose.exitLean;
      outgoing.root.rotation.y += pose.exitYaw;
      if (pose.progress >= 1) finish(actor);
      return true;
    },
    dispose(): void {
      disposed = true;
      cancelTimer();
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", visibility);
      cleanIncoming();
      delete canvas.dataset.homeActor;
    },
  };
}
