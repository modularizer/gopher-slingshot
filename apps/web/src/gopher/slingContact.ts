/** Character-local contact for the same sling fabric throughout the aim range. */
import { MathUtils, type Vector3 } from "three";
import { seatCenterZ } from "./launcherCradle";

/** Place the fabric below the hips, against the back, or toward the shoulder blades. */
export function slingContact(elevation: number, center: Vector3): number {
  const up = MathUtils.smoothstep(elevation, 12, 78);
  const down = MathUtils.smoothstep(-elevation, 5, 71);
  center.set(0, 0.295 * (1 - up) + 0.195 * down, seatCenterZ - 0.115 * (1 - up));
  return (Math.PI / 2) * (1 - up) + 0.24 * down;
}
