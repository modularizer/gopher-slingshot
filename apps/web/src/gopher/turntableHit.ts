/** Project a forward figure for pointer picks, using the zoomed camera projection. */
import { Vector3, type Group, type PerspectiveCamera } from "three";
import { compactSpotlightScale } from "./turntableMotion";

export function tapSlot(
  slots: readonly Group[],
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
  compactPosition?: number,
): number | undefined {
  const bounds = canvas.getBoundingClientRect();
  const point = new Vector3();
  let best = Math.max(30, bounds.height * 0.1);
  let hit: number | undefined;
  for (const [i, slot] of slots.entries()) {
    if (!slot.visible) continue;
    slot.getWorldPosition(point);
    if (point.z < 0.55) continue;
    const scale =
      compactPosition === undefined ? 1 : compactSpotlightScale(compactPosition, i, slots.length);
    point.y += 0.61 + (scale - 1) * 0.44;
    point.project(camera);
    const distance = Math.hypot(
      bounds.left + ((point.x + 1) * bounds.width) / 2 - x,
      bounds.top + ((1 - point.y) * bounds.height) / 2 - y,
    );
    if (distance >= best) continue;
    best = distance;
    hit = i;
  }
  return hit;
}
