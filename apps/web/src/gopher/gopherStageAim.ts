/** Aim guide and inset cameras within the real slingshot stage. */
import type { Group, PerspectiveCamera, Scene, Vector3 } from "three";
import { createLaunchAimArc } from "./launchAimArc";
import { noodleTime } from "./stageSabotage";
import { centerUncommittedDig, type StageInput } from "./stageInput";
import type { LaunchViewing } from "./useLaunchView";
import type { createLaunchDualView } from "./launchDualView";

type PaintScene = (
  scene: Scene,
  viewing: LaunchViewing | undefined,
  reduced: boolean,
  showingGuide?: boolean,
  comparisonHeading?: number,
  centerBeam?: boolean,
) => PerspectiveCamera | undefined;

export function createStageAim(
  props: Group,
  canvas: HTMLCanvasElement,
  camera: PerspectiveCamera,
  dual: ReturnType<typeof createLaunchDualView>,
  renderScene: PaintScene,
) {
  const aimArc = createLaunchAimArc(props, canvas);
  let idealArc: ReturnType<typeof createLaunchAimArc> | undefined;
  return function drawAim(
    scene: Scene,
    opts: StageInput,
    rider: Vector3,
    manualFocus: Vector3 | undefined,
    time: number,
  ): PerspectiveCamera {
    const guide = opts.presentation ? undefined : opts.aimArc;
    const locked = opts.cameraHeading !== undefined;
    const cameraBacked = opts.cameraFeed === true;
    const noodles = noodleTime(opts, time);
    const showingGuide = aimArc(guide, rider, locked, 0, cameraBacked, noodles);
    if (opts.idealAim && !idealArc) idealArc = createLaunchAimArc(props, canvas, true);
    idealArc?.(opts.idealAim, rider, true, opts.idealAim?.headingOffset, cameraBacked);
    if (!manualFocus)
      return (
        renderScene(
          scene,
          opts.presentation ? undefined : opts.launchViewing,
          opts.reducedMotion,
          showingGuide,
          opts.inlineDigPreview ? props.rotation.y : undefined,
          centerUncommittedDig(opts),
        ) ?? camera
      );
    dual.drawManual(scene, camera, manualFocus);
    return camera;
  };
}
