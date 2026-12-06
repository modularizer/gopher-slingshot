/** Let a few already budgeted starter costumes take over the home stage, one at a time. */
import type { Scene } from "three";
import { backgroundAssetPolicy } from "../backgroundAssetPolicy";
import { loadGopher, type GopherModel } from "../gopher/gopherModel";
import { starterStageAsset } from "../gopher/stageAssets";

const cast = ["pilot", "pirate", "engineer", "athlete"] as const;
const enterMs = 1_210;
const gapMs = 2_850;
const contact = 0.44;

const clamp = (n: number): number => Math.max(0, Math.min(1, n));
const ease = (n: number): number => n * n * (3 - 2 * n);

/** Vary entrances but keep the shoulder-check and footfalls aligned across costumes. */
export function paradeBeat(beat: number, elapsed: number) {
  const progress = clamp(elapsed / enterMs);
  const turn = beat % 2 === 0 ? 1 : -1;
  const approach = ease(clamp(progress / contact));
  const settle = ease(clamp((progress - contact) / (1 - contact)));
  const exit = clamp((progress - contact) / 0.46);
  const skid = 1 - (1 - exit) ** 2;
  const step = Math.sin(approach * Math.PI * 2);
  const vault = Math.sin(settle * Math.PI);
  const width = Math.sin(Math.PI * progress) ** 1.6;
  return {
    progress,
    width,
    entrantX: turn * (1.65 - 1.17 * approach - 0.48 * settle),
    entrantY: Math.abs(step) * 0.072 + vault * (beat % 2 === 0 ? 0.065 : 0.145),
    entrantYaw: turn * (-(1 - settle) * 0.86 + step * 0.12 + (beat === 2 ? vault * 0.6 : 0)),
    entrantLean: turn * (approach - settle) * 0.27,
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

/** Stage-owned queue; never render more than the outgoing and arriving gophers. */
export function mountHomeParade({ canvas, scene, visible, wake, promote, frameWidth }: Options) {
  let index = 0;
  let timer: number | undefined;
  let waiting = false;
  let disposed = false;
  let started = false;
  let incoming: GopherModel | undefined;
  let begins: number | undefined;
  let queued: string | undefined;
  let pausedAt: number | undefined;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const allowed = (): boolean =>
    !disposed && visible() && !motion.matches && backgroundAssetPolicy() === "full";

  function schedule(): void {
    if (
      !started ||
      !allowed() ||
      timer !== undefined ||
      incoming ||
      waiting ||
      index >= cast.length
    )
      return;
    timer = window.setTimeout(() => {
      timer = undefined;
      if (!allowed()) return;
      const costume = cast[index];
      if (!costume) return;
      waiting = true;
      void preload(costume);
    }, gapMs);
  }

  async function preload(costume: string): Promise<void> {
    try {
      const actor = await loadGopher(costume, starterStageAsset, true);
      if (!allowed()) {
        actor.dispose();
        return;
      }
      incoming = actor;
      queued = costume;
      actor.pose("Idle", 0.15);
      actor.root.visible = false;
      scene.add(actor.root);
      wake();
    } catch {
      if (!disposed) index++;
    } finally {
      waiting = false;
      schedule();
    }
  }

  function cleanIncoming(): void {
    incoming?.root.removeFromParent();
    incoming?.dispose();
    incoming = undefined;
    queued = undefined;
    begins = undefined;
    delete canvas.dataset.homeEntrance;
    frameWidth(0);
  }

  function visibility(): void {
    window.clearTimeout(timer);
    timer = undefined;
    if (motion.matches) cleanIncoming();
    if (document.hidden) {
      pausedAt = performance.now();
      return;
    }
    if (pausedAt !== undefined && begins !== undefined) begins += performance.now() - pausedAt;
    pausedAt = undefined;
    schedule();
  }
  document.addEventListener("visibilitychange", visibility);
  motion.addEventListener("change", visibility);

  return {
    ready(): void {
      canvas.dataset.homeActor = "classic";
      started = true;
      schedule();
    },
    frame(outgoing: GopherModel, now: number, busy: boolean): boolean {
      if (!incoming || !queued || !allowed()) return false;
      if (begins === undefined) {
        if (busy) return false;
        begins = now;
        canvas.dataset.homeEntrance = queued;
      }
      const pose = paradeBeat(index, now - begins);
      frameWidth(pose.width);
      incoming.root.visible = true;
      incoming.root.position.set(pose.entrantX, pose.entrantY, 0.045);
      incoming.root.rotation.set(0, pose.entrantYaw, pose.entrantLean);
      outgoing.root.position.x += pose.exitX;
      outgoing.root.position.y += pose.exitY;
      outgoing.root.rotation.z += pose.exitLean;
      outgoing.root.rotation.y += pose.exitYaw;
      if (pose.progress < 1) return true;
      const actor = incoming;
      incoming = undefined;
      begins = undefined;
      actor.root.position.set(0, 0, 0);
      actor.root.rotation.set(0, 0, 0);
      const costume = queued;
      canvas.dataset.homeActor = costume;
      delete canvas.dataset.homeEntrance;
      queued = undefined;
      promote(actor, costume);
      index++;
      schedule();
      return true;
    },
    dispose(): void {
      disposed = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", visibility);
      cleanIncoming();
      delete canvas.dataset.homeActor;
    },
  };
}
