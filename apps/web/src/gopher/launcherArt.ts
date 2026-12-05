/** Real mesh-based, animated versions of the nine illustrated launcher props. */
import { Group, Quaternion, Vector3 } from "three";
import { bandTarget, makeTether } from "./launcherBands";
import { makeCradle, sitterYaw } from "./launcherCradle";
import { launcherEffects } from "./launcherEffects";
import { makeFrame } from "./launcherFrame";
import { launchCue, launcherId, launcherPose } from "./launcherMotion";
import { createForkFlex } from "./launcherForkFlex";
import { slingContact } from "./slingContact";
import { makeCoats } from "./launcherModelParts";

export interface LauncherArt {
  root: Group;
  /** Unshimmed seat-local character pivot, expressed in the stage coordinate frame. */
  seat: Vector3;
  /** Character orientation, separate from the fabric pivot. */
  seatOrientation: Quaternion;
  fabricOrientation: Quaternion;
  contactCenter: Vector3;
  contactTilt: Quaternion;
  /** Fork plane depth in the frame's own coordinate system. */
  forkDepth: number;
  duration: number;
  /** Normalized pull [0, 1]. A negative time previews aiming without release effects. */
  update(pull: number, releaseSeconds: number, elevation?: number): void;
}

/** Create a tier-specific 3D launcher with a moving elastic, saddle, and launch effects. */
export function createLauncher(id: string): LauncherArt {
  const variant = launcherId(id);
  const cue = launchCue(variant);
  const root = new Group();
  root.name = variant + " launcher";
  const body = new Group();
  body.name = "Launcher body";
  root.add(body);
  const materials = makeCoats();
  const solidFrame = new Group();
  solidFrame.name = "Fork assembly";
  body.add(solidFrame);
  const frame = makeFrame(variant, solidFrame, materials);
  const flexFork = createForkFlex(solidFrame, variant);
  // Stage-space locator for the empty sling's swing through the center of the fork.
  const saddleDepthOffset = 0.15;
  const forkDepth = (frame.anchors[0][2] + frame.anchors[1][2]) / 2;
  const forkPlane = forkDepth - saddleDepthOffset;
  const forkTipHeight = (frame.anchors[0][1] + frame.anchors[1][1]) / 2;
  const pouch = makeCradle(body, materials, variant);
  const energy = variant === "orbital" || variant === "planet";
  const metal = variant === "country" || variant === "continent";
  const band = energy ? materials.glow : metal ? materials.gold : materials.elastic;
  const radius = variant === "grass" ? 0.016 : energy ? 0.026 : 0.022;
  const left = makeTether(body, band, radius, frame.anchors[0], -1);
  const right = makeTether(body, band, radius, frame.anchors[1], 1);
  const effects = launcherEffects(root, frame, variant, cue);
  const seat = new Vector3();
  const end = new Vector3();
  const up = new Vector3(0, 1, 0);
  const yaw = new Quaternion().setFromAxisAngle(up, sitterYaw);
  const hinge = new Vector3(1, 0, 0);
  const seatOrientation = new Quaternion();
  const fabricOrientation = new Quaternion();
  const contactTilt = new Quaternion();
  const contactCenter = new Vector3();

  const update = (pull: number, releaseSeconds: number, elevation = 0): void => {
    const pose = launcherPose(cue, pull, releaseSeconds, forkPlane);
    const pitch = (Math.max(-90, Math.min(90, elevation)) * Math.PI) / 180;
    const forkTip = pitch * 0.13;
    const slingPitch = pitch - forkTip;
    const travel = pose.pouchZ - forkPlane;
    body.rotation.x = forkTip + pose.recoil * 0.55;
    body.rotation.z = pose.pouchX * 0.13;
    // The fork tilts slightly; the draw stretches along the shot line.
    const incline = Math.sin(pitch);
    const rise = pose.returnProgress ** 1.35;
    const fabricTilt = slingContact(elevation, contactCenter);
    // Moving the contact up the animal must not lower its feet into the fork.
    const contactRise = contactCenter.y * (0.64 + 0.36 * rise);
    const contactSetback = contactCenter.y * (0.68 + (1 - pull) * 1.15) * (1 - rise);
    const drawHeight = Math.max(
      0.24,
      pose.pouchY -
        0.29 -
        travel * Math.sin(slingPitch) * 0.69 +
        Math.max(0, incline) * 0.24 +
        0.25 * Math.max(0, incline) ** 3 +
        0.12 * Math.cos(pitch) +
        0.39 * Math.max(0, -incline) ** 1.35,
    );
    const releaseHeight = forkTipHeight + 0.18 - incline * (travel - (0.29 - forkPlane)) * 0.62;
    pouch.position.set(
      pose.pouchX,
      drawHeight + (releaseHeight - drawHeight) * rise + contactRise,
      forkDepth +
        contactSetback +
        travel * (0.15 + 0.85 * Math.cos(slingPitch)) +
        Math.max(0, -incline) * 0.31 * (1 - rise) +
        Math.max(0, incline) ** 1.25 * 0.48 * (1 - pull * 0.28) * (1 - rise) +
        Math.abs(incline) * rise * 0.16 * Math.exp(-Math.max(0, pose.action) * 17),
    );
    // The animal stays mostly upright while the fabric travels around its silhouette.
    seatOrientation.setFromAxisAngle(hinge, pitch * 0.21).multiply(yaw);
    contactTilt.setFromAxisAngle(hinge, fabricTilt);
    fabricOrientation.copy(seatOrientation).multiply(contactTilt);
    pouch.quaternion.copy(body.quaternion).invert().multiply(fabricOrientation);
    root.worldToLocal(pouch.getWorldPosition(seat));
    if (seat.y < 0.22) {
      // At near-vertical aim the rotating body also lowers a deeply drawn pouch.
      const vertical = Math.cos(body.rotation.x) * Math.cos(body.rotation.z);
      pouch.position.y += (0.22 - seat.y) / vertical;
      root.worldToLocal(pouch.getWorldPosition(seat));
    }
    flexFork(pose.forkLoad);
    left(
      body.worldToLocal(bandTarget(pouch, -1, end)),
      pose.bandTension,
      pose.bandFlutter,
      pose.forkLoad * flexFork.travel,
    );
    right(
      body.worldToLocal(bandTarget(pouch, 1, end)),
      pose.bandTension,
      pose.bandFlutter,
      pose.forkLoad * flexFork.travel,
    );
    effects(pose, pull, releaseSeconds);
  };
  update(0, -1);
  return {
    root,
    seat,
    seatOrientation,
    fabricOrientation,
    contactCenter,
    contactTilt,
    forkDepth,
    duration: cue.duration,
    update,
  };
}
