/** Optional render-only pranks on the existing aiming and replay stages. */
import { Vector3, type Group, type PerspectiveCamera, type Scene } from "three";
import { createGooseOpening } from "./gooseOpening";
import { createNoodleSlurp } from "./beamNoodleSlurp";
import type { GopherModel } from "./gopherModel";
import type { LaunchPresentation } from "./launchPresentation";
import type { StageInput } from "./stageInput";
import { createStageGifts } from "./stageGifts";
import { createWetCement } from "./wetCement";

export function noodleTime(input: StageInput, time: number): number | undefined {
  if (input.sabotage !== "beam-noodles" || !input.holding || input.presentation) return;
  return input.reducedMotion ? 0.36 : time;
}

function cementActive(opts: StageInput): boolean {
  return opts.sabotage === "wet-cement" || opts.presentation?.sabotage === "wet-cement";
}

export function createStageSabotage(canvas: HTMLCanvasElement) {
  let opener: ReturnType<typeof createGooseOpening> | undefined;
  let noodles: ReturnType<typeof createNoodleSlurp> | undefined;
  let cement: ReturnType<typeof createWetCement> | undefined;
  const gaze = new Vector3();
  const gifts = createStageGifts(canvas);
  return {
    closeup(
      scene: Scene,
      props: Group,
      gopher: GopherModel,
      opts: StageInput,
      elapsed: number,
      sampled: number,
    ): void {
      if (cementActive(opts)) cement ??= createWetCement();
      cement?.closeup(scene, props, gopher, opts, elapsed, sampled);
      gifts.closeup(scene, props, gopher, opts, elapsed, sampled);
      const slurping = opts.presentation?.sabotage === "beam-noodles" && !opts.reducedMotion;
      if (slurping) noodles ??= createNoodleSlurp();
      noodles?.update(gopher, slurping ? sampled : undefined);
    },
    openGoose(
      scene: Scene,
      props: Group,
      opts: StageInput,
      elapsed: number,
      camera: PerspectiveCamera,
    ): void {
      if (opts.sabotage === "goose-inspector" && opts.gooseVisit)
        opener ??= createGooseOpening(canvas);
      opener?.draw(scene, props, opts, elapsed, camera);
    },
    opening(): boolean {
      return opener?.playing() || gifts.playing();
    },
    frameMuzzle(
      camera: PerspectiveCamera | undefined,
      gopher: GopherModel,
      opts: StageInput,
      sampled: number,
    ): void {
      gifts.frameHeldGift(camera, gopher, opts, sampled);
      if (
        !camera ||
        opts.presentation?.sabotage !== "beam-noodles" ||
        opts.reducedMotion ||
        sampled >= 0.86
      )
        return;
      // A slight front-side angle shows the mouth against the same scenery and launcher.
      gopher.root.getWorldPosition(gaze);
      camera.position.set(gaze.x + 2.66 + 0.65 * sampled, gaze.y + 0.81, gaze.z - 2.26);
      gaze.y += 0.54;
      camera.lookAt(gaze);
    },
    journey(
      scene: Scene,
      shot: LaunchPresentation,
      gopher: GopherModel,
      time: number,
      elapsed: number,
      reduced: boolean,
      camera?: PerspectiveCamera,
      progress = 0,
    ): void {
      if (shot.sabotage === "beam-noodles" && !reduced) noodles ??= createNoodleSlurp();
      noodles?.update(gopher, reduced ? undefined : elapsed);
      cement?.journey(scene, shot, gopher, time);
      if (shot.sabotage === "teddy-gift") gifts.journey(gopher, camera, time, progress);
    },
    dispose(): void {
      noodles?.dispose();
      cement?.dispose();
      opener?.dispose();
      gifts.dispose();
    },
  };
}
