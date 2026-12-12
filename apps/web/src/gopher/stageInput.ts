/** Public inputs for the aiming and replay stage. */
import type { AdvanceClockListener } from "../advanceClock";
import type { ReplayCameo, ReplayCameoLane } from "../sponsors/cameoSchedule";
import type { AimTrajectory } from "../aimTrajectory";
import type { CompassReading } from "./groundCompass";
import type { ManualAim } from "./manualAimCamera";
import type { LaunchViewing } from "./useLaunchView";
import type { LaunchPresentation } from "./launchPresentation";
import type { LaunchSceneId } from "./launchScenes";
import type { ReplayPhotoCredit } from "./replayArrivalPhoto";
import type { StagePhotoRequest } from "./photoGround";

import type { SabotageKind } from "../roomSabotage";
import type { Outfit } from "../playerProgress/rewards";

export interface StageInput {
  launcher: string;
  /** Cosmetic next-turn prank, never an input to the shot simulator. */
  sabotage?: SabotageKind | undefined;
  gooseVisit?: string | undefined;
  costume: string;
  outfit?: Outfit | undefined;
  scenery?: LaunchSceneId;
  photo?: StagePhotoRequest | undefined;
  onArrivalPhoto?: ((credit: ReplayPhotoCredit | undefined) => void) | undefined;
  power: number;
  elevation: number;
  holding: boolean;
  preparing?: boolean | undefined;
  presentation: LaunchPresentation | undefined;
  reducedMotion: boolean;
  launchViewing?: LaunchViewing | undefined;
  manualAim?: ManualAim | undefined;
  worldHeading?: number | undefined;
  cameraHeading?: number | undefined;
  cameraFeed?: boolean | undefined;
  bare?: boolean | undefined;
  compass?: CompassReading | undefined;
  aimArc?: AimTrajectory | undefined;
  idealAim?: (AimTrajectory & { headingOffset: number }) | undefined;
  inlineDigPreview?: boolean | undefined;
  onReplayCameo?: ((id: ReplayCameo, lane: ReplayCameoLane) => void) | undefined;
  onPlaybackTiming?: AdvanceClockListener | undefined;
  onReplayFrame?: ((canvas: HTMLCanvasElement) => void) | undefined;
  onPlaybackEnd?: (() => void) | undefined;
}

/** Stabilize only the live, pre-lock dig. Keep normal camera behavior after release. */
export function centerUncommittedDig(opts: StageInput): boolean {
  return opts.cameraFeed === true && opts.cameraHeading === undefined && opts.elevation < 0;
}
