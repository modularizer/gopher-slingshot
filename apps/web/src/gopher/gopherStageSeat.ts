/** One continuous seat/character relationship for aiming, elastic release, and separation. */
import { playCue } from "../audio/gameAudio";
import { costumes } from "./costumes";
import { Euler, Quaternion, Vector3 } from "three";
import { closeupDuration, flightDirection, flightRoutine } from "./gopherFlight";
import type { GopherModel } from "./gopherModel";
import type { StageInput } from "./gopherStage";
import { aimIdleSeconds, blinkAt, blinkCycle, idleIntroSeconds } from "./stageIdle";
import { airborneBlend, exitPose, type LaunchPresentation } from "./launchPresentation";
import type { LauncherArt } from "./launcherArt";
import { seatCenterZ, sitterYaw } from "./launcherCradle";
import { launchCue, type LaunchCue } from "./launcherMotion";

const fabricOffset = new Vector3();
const contactOffset = new Vector3();
const aimRotation = new Euler(0, sitterYaw, 0, "YXZ");
const targetRotation = new Quaternion();
const travel = new Vector3();

function sit(gopher: GopherModel, launcher: LauncherArt): void {
  const rotation = launcher.seatOrientation;
  gopher.root.quaternion.copy(rotation);
  gopher.root.position.copy(launcher.seat);
  const lift = gopher.seatLift(launcher.contactCenter, launcher.contactTilt);
  gopher.root.position.add(
    fabricOffset.set(0, lift, seatCenterZ).applyQuaternion(launcher.fabricOrientation),
  );
  gopher.root.position.sub(contactOffset.copy(launcher.contactCenter).applyQuaternion(rotation));
}

function drawFrame(power: number, releaseProgress: number): number {
  return power * 0.78 * (1 - releaseProgress * 0.23);
}

function aim(gopher: GopherModel, opts: StageInput, elapsed: number): void {
  const cycle = elapsed % blinkCycle;
  const blink =
    !opts.holding && !opts.reducedMotion && cycle >= blinkAt
      ? (cycle - blinkAt) / (blinkCycle - blinkAt)
      : undefined;
  if (opts.power > 0.005) {
    gopher.pose("PullBack", drawFrame(opts.power, 0), undefined, blink, 1);
  } else {
    gopher.pose(
      "Idle",
      opts.reducedMotion ? 0 : aimIdleSeconds(elapsed) / idleIntroSeconds,
      undefined,
      blink,
      1,
    );
  }
}

function poseAirborne(
  gopher: GopherModel,
  shot: LaunchPresentation,
  cue: LaunchCue,
  flying: number,
  weight: number,
): number {
  const tunnel = shot.mode === "tunnel";
  const sample = tunnel ? undefined : flightRoutine(cue, flying);
  const transition =
    weight < 1
      ? {
          clip: "PullBack",
          progress: drawFrame(shot.power, 1),
          weight: 1 - weight,
        }
      : sample?.from;
  gopher.pose(
    sample?.clip ?? "DigUnderground",
    sample?.progress ?? (flying * 1.42) % 1,
    transition,
    undefined,
    1 - weight,
  );
  return sample?.tracking ?? 0;
}

function airborne(
  gopher: GopherModel,
  shot: LaunchPresentation,
  cue: LaunchCue,
  flying: number,
  start: Vector3,
  startRotation: Quaternion,
): void {
  const tunnel = shot.mode === "tunnel";
  const exit = exitPose(shot.mode, flying, shot.elevation);
  const weight = airborneBlend(flying);
  const tracking = poseAirborne(gopher, shot, cue, flying, weight);
  gopher.root.position.copy(start);
  gopher.root.position.y += exit.lift;
  gopher.root.position.z -= exit.distance;
  flightDirection(travel, flying, shot.elevation);
  aimRotation.set(
    tunnel ? -exit.pitch * 1.25 : -Math.atan2(travel.y, -travel.z),
    tunnel ? sitterYaw + Math.min(flying * 1.28, 0.36) : Math.PI,
    tunnel ? -0.1 : 0,
    "YXZ",
  );
  gopher.root.quaternion
    .copy(startRotation)
    .slerp(targetRotation.setFromEuler(aimRotation), weight);
  gopher.aimHeadAlong(travel, tracking);
}

interface SeatChoreography {
  (gopher: GopherModel, opts: StageInput, elapsed: number): number;
  anchor: Vector3;
  detach: number;
  /** Seat position with no pull, so a camera can stay put while the rider is drawn back. */
  rest: (gopher: GopherModel, opts: StageInput, out: Vector3) => Vector3;
}

/** Create a scrub/replay sampler that preserves both props and the exact detachment pose. */
export function createSeatChoreography(launcher: LauncherArt): SeatChoreography {
  const anchor = new Vector3();
  const anchorRotation = new Quaternion();
  let previous = -1;
  let released = false;
  let anchored: LaunchPresentation | undefined;
  function soundShot(shot: LaunchPresentation, opts: StageInput, flying: number): void {
    if (
      !released &&
      !opts.preparing &&
      !opts.reducedMotion &&
      previous < 0 &&
      flying >= 0 &&
      flying < 0.12
    ) {
      released = true;
      playCue("sling_snap");
      if (shot.mode === "flight") {
        const profile = Math.max(
          0,
          costumes.findIndex(({ id }) => id === opts.costume),
        );
        playCue("launch_cry", { text: "Yikahooo!", profile });
      }
    }
    previous = flying;
  }
  const update = (gopher: GopherModel, opts: StageInput, elapsed: number): number => {
    const shot = opts.presentation;
    if (!shot) {
      anchored = undefined;
      launcher.update(opts.power, -1, opts.elevation);
      aim(gopher, opts, elapsed);
      sit(gopher, launcher);
      return -1;
    }
    const cue = launchCue(shot.launcher);
    product.detach = cue.detachSeconds;
    const time = Math.min(elapsed, closeupDuration(cue, shot.mode));
    if (anchored !== shot) {
      launcher.update(shot.power, cue.detachSeconds, shot.elevation);
      gopher.pose("PullBack", drawFrame(shot.power, 1), undefined, undefined, 1);
      sit(gopher, launcher);
      anchor.copy(gopher.root.position);
      anchorRotation.copy(gopher.root.quaternion);
      anchored = shot;
      previous = -1;
      released = false;
    }
    launcher.update(shot.power, time, shot.elevation);
    const flying = time - cue.detachSeconds;
    soundShot(shot, opts, flying);
    if (flying < 0) {
      const phase = (time / cue.detachSeconds) ** 2;
      gopher.pose("PullBack", drawFrame(shot.power, phase), undefined, undefined, 1);
      sit(gopher, launcher);
    } else airborne(gopher, shot, cue, flying, anchor, anchorRotation);
    return time;
  };
  const rest = (gopher: GopherModel, opts: StageInput, out: Vector3): Vector3 => {
    const relaxed = { ...opts, power: 0 };
    launcher.update(0, -1, opts.elevation);
    aim(gopher, relaxed, 0);
    sit(gopher, launcher);
    return out.copy(gopher.root.position);
  };
  const product = Object.assign(update, { anchor, detach: 0, rest });
  return product;
}
