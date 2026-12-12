/** Own the lightweight launch rider and swap it in place once detail is ready. */
import type { Group } from "three";
import { backgroundAssetPolicy } from "../backgroundAssetPolicy";
import {
  loadGopher,
  loadReplayGopher,
  loadStageGopher,
  loadStarterGopher,
  type GopherModel,
} from "./gopherModel";
import { outfitItems } from "../playerProgress/rewards";
import { attachOutfit } from "./rewardGear";
import type { StageInput, StageView } from "./gopherStage";

interface Options {
  initial: Pick<StageInput, "costume" | "presentation" | "outfit">;
  view: Pick<StageView, "asset"> | undefined;
  props: Group;
  canvas: Pick<HTMLCanvasElement, "dataset">;
  scenery: Promise<unknown>;
  wake: () => void;
  unavailable: () => void;
}

/** Game replays keep authored motion without waiting for the Studio’s full asset. */
export function stageRider({ initial, view, props, canvas, scenery, wake, unavailable }: Options) {
  const progressive = !view && !initial.presentation;
  const replay = !view && Boolean(initial.presentation);
  let active: GopherModel | undefined;
  let pending: GopherModel | undefined;
  let disposed = false;
  let upgrading = false;
  let removeGear: (() => void) | undefined;
  let tier: "starter" | "detailed" | "replay" = progressive
    ? "starter"
    : replay
      ? "replay"
      : "detailed";

  function mount(next: GopherModel): void {
    removeGear?.();
    const gear = initial.outfit && outfitItems(initial.outfit);
    removeGear = initial.outfit && attachOutfit(next.root, initial.outfit);
    if (gear?.length) canvas.dataset.reward = gear.join(" ");
    if (active) {
      next.root.position.copy(active.root.position);
      next.root.quaternion.copy(active.root.quaternion);
      next.root.scale.copy(active.root.scale);
      active.root.removeFromParent();
      active.dispose();
    }
    active = next;
    props.add(next.root);
    canvas.dataset.riderTier = tier;
  }

  function receive(model: GopherModel): void {
    if (disposed) model.dispose();
    else {
      mount(model);
      wake();
    }
  }

  const start = progressive
    ? loadStarterGopher(initial.costume).catch((error: unknown) => {
        if (initial.costume === "classic") throw error;
        return loadStarterGopher("classic");
      })
    : replay
      ? loadReplayGopher(initial.costume)
      : Promise.all([loadStageGopher(initial.costume, view?.asset), scenery]).then(
          ([model]) => model,
        );
  void start.then(receive).catch((error: unknown) => {
    if (disposed) return;
    console.warn("3D scene unavailable", error);
    unavailable();
  });

  function canUpgrade(): boolean {
    return progressive && !upgrading && !disposed && !document.hidden && canUpgradeRider();
  }

  return {
    current(holding = true): GopherModel | undefined {
      if (pending && !holding) {
        tier = "detailed";
        mount(pending);
        pending = undefined;
      }
      return active;
    },
    afterPaint(holding: boolean): void {
      if (holding || !canUpgrade()) return;
      upgrading = true;
      void loadGopher(initial.costume)
        .then((model) => {
          if (disposed) model.dispose();
          else {
            pending = model;
            wake();
          }
        })
        .catch((error: unknown) => {
          if (!disposed) console.debug("Keeping the launch starter rig.", error);
        });
    },
    dispose(): void {
      disposed = true;
      pending?.dispose();
      pending = undefined;
      removeGear?.();
      delete canvas.dataset.reward;
      active?.root.removeFromParent();
      active?.dispose();
      active = undefined;
      delete canvas.dataset.riderTier;
    },
  };
}

function canUpgradeRider(): boolean {
  const hints: Navigator & { deviceMemory?: number } = navigator;
  return (
    !(typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches) &&
    hints.onLine &&
    hints.hardwareConcurrency >= 4 &&
    (hints.deviceMemory ?? 4) >= 4 &&
    backgroundAssetPolicy() === "full"
  );
}
