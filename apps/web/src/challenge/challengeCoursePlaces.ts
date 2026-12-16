/** Privacy-safe origins for both kinds of shareable challenge. */
import { shareablePlace } from "../recapLink";

const privateStart = "sf";
const privateTarget = "photo-times-square";

/** Real locations are selected independently on each device. */
export function personalChallengeOrigin(origin: string): boolean {
  return origin.startsWith("geo:gps:");
}

/** Supply a bundled fallback without exposing a measured location. */
export function safeCourse(origin: string, target: string) {
  const targetId = shareablePlace(target) ? target : privateTarget;
  if (shareablePlace(origin) && origin !== targetId) return { originId: origin, targetId };
  return { originId: targetId === privateStart ? privateTarget : privateStart, targetId };
}
