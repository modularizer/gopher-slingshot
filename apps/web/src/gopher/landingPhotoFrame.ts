/** Anchor the panorama on the exact impact stage and give it time on screen before contact. */
import type { Vector3 } from "three";
import { cinematicContactSeconds, fade, type CinematicRoute } from "./cinematicFlight";

export interface LandingPhotoAnchor {
  point: Vector3;
  rotationY: number;
  /** Preserve the 3D opening under the photographic ground patch. */
  hole?: Vector3;
}

export interface LandingPhotoFrame {
  amount: number;
  mayBegin: boolean;
  anchor?: LandingPhotoAnchor;
}

/** Correct world-north to the film's compressed horizontal direction at impact. */
export function landingPhotoRotation(bearingDeg: number, approach: Vector3): number {
  return (bearingDeg * Math.PI) / 180 - Math.atan2(approach.x, -approach.z);
}

export function landingPhotoAnchor(
  route: CinematicRoute,
  approach: Vector3,
  bearingDeg: number,
): LandingPhotoAnchor {
  const point = route.touchdown.clone();
  // The scored rider's rest origin is a little above the contact plane.
  point.y -= 0.19;
  return { point, rotationY: landingPhotoRotation(bearingDeg, approach) };
}

/** Use playback seconds, so a compressed final descent still shows the actual landing setting. */
export function flightPhotoFrame(
  seconds: number,
  contact: number,
  anchor: LandingPhotoAnchor,
): LandingPhotoFrame {
  const start = contact - Math.min(1.85, contact * 0.45);
  const end = contact - Math.min(0.42, contact * 0.16);
  return { amount: fade(start, end, seconds), mayBegin: seconds < end, anchor };
}

/** Underground footage keeps the original horizon-only arrival and cutaway. */
export function tunnelPhotoFrame(seconds: number, contact: number): LandingPhotoFrame {
  return { amount: fade(contact, contact + 0.75, seconds), mayBegin: true };
}

export function flightPhotoContact(route: CinematicRoute): number {
  return route.playbackTime(cinematicContactSeconds);
}

/** Bring in the same landing panorama at the exit, keeping it for the rescue. */
export function digLandingPhotoFrame(
  seconds: number,
  start: number,
  anchor: LandingPhotoAnchor,
  water: boolean,
): LandingPhotoFrame {
  const preRoll = water ? 0 : 0.26;
  const end = start + (water ? 0.17 : 0.6);
  return {
    amount: fade(start - preRoll, end, seconds),
    mayBegin: seconds < end,
    anchor,
  };
}
