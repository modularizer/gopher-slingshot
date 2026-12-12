/** Cut from the judge to the actual appellant and animate their reaction in the same room. */
import { MathUtils, Vector3, type Group, type OrthographicCamera } from "three";
import type { CourtEvidence } from "../roomAppeals";
import { apexActing } from "../sponsors/apex/apexActing";
import type { GopherModel } from "./gopherModel";

export const courtReactionSeconds = 16.04;

/** Blend a startled beat into a little victory hop or a paw-to-forehead slump. */
export function courtReactionPose(seconds: number, evidence: CourtEvidence) {
  const t = Math.max(0, seconds - courtReactionSeconds);
  const appear = MathUtils.smoothstep(t, 0.04, 0.33);
  const settle = MathUtils.smoothstep(t, 1.38, 2.22);
  const spring = Math.sin(Math.PI * MathUtils.clamp((t - 0.14) / 0.65, 0, 1));
  const lost = evidence === "glitch";
  return {
    lift: lost ? -0.044 * appear : 0.14 * spring,
    pitch: lost ? 0.19 * appear : -0.12 * spring,
    arms: appear * (1 - (lost ? 0.24 : 0.82) * settle),
    facing: MathUtils.smoothstep(t, 0, 0.58),
    lost,
  };
}

/** Keep the claimant idle until the verdict, then give the exact same model a reaction. */
export function createCourtClaimant(model: GopherModel, stage: Group, evidence: CourtEvidence) {
  const acting = apexActing(model.root, true);
  const point = new Vector3();
  return (seconds: number) => {
    const pose = courtReactionPose(seconds, evidence);
    stage.rotation.y = -0.49 + 0.57 * pose.facing;
    model.root.position.y = pose.lift;
    model.root.rotation.x = pose.pitch;
    model.pose("Idle", 0.23 + 0.08 * Math.sin(seconds * 2.6));
    if (pose.lost) {
      acting.right(model.root.localToWorld(point.set(-0.13, 0.67, 0.17)), pose.arms * 0.85);
      acting.look(point.set(1.18, 0.4, 3), pose.arms * 0.73);
    } else {
      acting.left(model.root.localToWorld(point.set(0.31, 0.74, 0.16)), pose.arms);
      acting.right(model.root.localToWorld(point.set(-0.31, 0.72, 0.16)), pose.arms);
      acting.look(point.set(1.39, 1.36, 5), pose.arms * 0.72);
      acting.mouth(pose.arms * 0.23);
    }
  };
}

/** A real camera cut, followed by a gentle push in on the claimant's face. */
export function frameCourtReaction(camera: OrthographicCamera, seconds: number): void {
  const lean = MathUtils.smoothstep(seconds, courtReactionSeconds, courtReactionSeconds + 1.7);
  camera.position.set(1.37, 1.27, 5.76);
  camera.lookAt(1.13, 0.89 + 0.02 * lean, 1.24);
  camera.zoom = 2.62 + 0.11 * lean;
}
