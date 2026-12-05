/** Empty scenery turns the camera; grabbing the rider keeps the pull gesture. */
import { wrapHeading } from "./controls";

export function orbitAim(heading: number, elevation: number, dx: number, dy: number) {
  return {
    heading: wrapHeading(heading + dx * 0.42),
    elevation: Math.max(-89, Math.min(89, elevation - dy * 0.38)),
  };
}

export function grabbedRider(surface: HTMLElement, x: number, y: number): boolean {
  const rect = surface.getBoundingClientRect();
  const canvas = surface.querySelector<HTMLCanvasElement>("canvas[data-manual-aim]");
  const px = Number(canvas?.dataset.pullX ?? 0.5);
  const py = Number(canvas?.dataset.pullY ?? 0.48);
  const radius = Math.min(260, Math.max(120, rect.width * 0.3));
  const dx = x - rect.left - px * rect.width;
  // The gopher hangs below its anchor point, so the grab zone reaches further down.
  const dy = y - rect.top - py * rect.height - radius * 0.3;
  return Math.hypot(dx * 0.85, dy * 0.7) <= radius;
}

/** True when a point lands inside the rounded side-view inset the stage draws in its corner. */
export function grabbedInset(surface: HTMLElement, x: number, y: number): boolean {
  const rect = surface.getBoundingClientRect();
  const box = surface.querySelector<HTMLCanvasElement>("canvas")?.dataset.insetBox;
  if (!box) return false;
  const [left, top, width, height] = box.split(",").map(Number);
  if (left === undefined || top === undefined || width === undefined || height === undefined)
    return false;
  const fx = (x - rect.left) / rect.width;
  const fy = (y - rect.top) / rect.height;
  return fx >= left && fx <= left + width && fy >= top && fy <= top + height;
}

/** The compass pedestal's rim on screen as fractions of the surface, once the stage has drawn it. */
export function compassRing(
  surface: HTMLElement,
): { x: number; y: number; radius: number } | undefined {
  const text = surface.querySelector<HTMLCanvasElement>("canvas")?.dataset.compassRing;
  const [x, y, radius] = text?.split(",").map(Number) ?? [];
  if (x === undefined || y === undefined || radius === undefined) return undefined;
  return Number.isFinite(x + y + radius) ? { x, y, radius } : undefined;
}
