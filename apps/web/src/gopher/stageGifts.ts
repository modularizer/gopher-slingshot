/** The two gifts only allocate 3D art in a round that actually uses them. */
import type { Group, PerspectiveCamera, Scene } from "three";
import type { GopherModel } from "./gopherModel";
import type { StageInput } from "./stageInput";
import { createCoffeeGift } from "./coffeeGift";
import { createTeddyGift, teddyCamera, teddyPeek } from "./teddyGift";

export function createStageGifts(canvas: HTMLCanvasElement) {
  let coffee: ReturnType<typeof createCoffeeGift> | undefined;
  let teddy: ReturnType<typeof createTeddyGift> | undefined;
  const portrait = teddyCamera();
  function hold(gopher: GopherModel, phase: "aim" | "release" | "journey"): void {
    teddy ??= createTeddyGift();
    const error = teddy.hold(gopher);
    canvas.dataset.stageGift = "teddy-gift";
    canvas.dataset.teddyCarry = phase;
    if (error !== undefined) canvas.dataset.teddyGripError = error.toFixed(3);
  }
  function coffeeOrReset(item: StageInput["sabotage"]): void {
    if (item === "coffee-gift") {
      coffee ??= createCoffeeGift();
      canvas.dataset.stageGift = item;
    }
    teddy?.hide();
    delete canvas.dataset.teddyCarry;
    delete canvas.dataset.teddyGripError;
    delete canvas.dataset.teddyFlightProgress;
  }

  return {
    closeup(
      scene: Scene,
      props: Group,
      gopher: GopherModel,
      opts: StageInput,
      elapsed: number,
      sampled: number,
    ): void {
      const item = opts.presentation?.sabotage ?? opts.sabotage;
      if (item === "teddy-gift" && !opts.preparing) {
        hold(gopher, opts.presentation ? "release" : "aim");
      } else coffeeOrReset(item);
      coffee?.closeup(scene, props, gopher, opts, elapsed, sampled);
    },
    frameHeldGift(
      camera: PerspectiveCamera | undefined,
      gopher: GopherModel,
      opts: StageInput,
      sampled: number,
    ): void {
      if (camera && opts.presentation?.sabotage === "teddy-gift" && sampled < 1.26)
        portrait(camera, gopher, Math.max(0.03, 0.93 * (1 - sampled / 1.55)));
    },
    journey(
      gopher: GopherModel,
      camera: PerspectiveCamera | undefined,
      seconds: number,
      progress: number,
    ): void {
      hold(gopher, "journey");
      canvas.dataset.teddyFlightProgress = progress.toFixed(3);
      if (camera) portrait(camera, gopher, teddyPeek(seconds));
    },
    playing(): boolean {
      return coffee?.playing() ?? false;
    },
    dispose(): void {
      coffee?.dispose();
      teddy?.dispose();
    },
  };
}
