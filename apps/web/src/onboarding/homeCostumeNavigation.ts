/** Lightweight roster navigation shared by the first-paint portrait and the live stage. */
import { standardCostumes as costumes } from "../gopher/costumes";

export type CostumeDirection = -1 | 1;

export function homeCostumeIndex(index: number, by: number): number {
  return (((index + by) % costumes.length) + costumes.length) % costumes.length;
}

export function swipeCostume(dx: number, dy: number): CostumeDirection | undefined {
  return Math.abs(dx) >= 34 && Math.abs(dx) > Math.abs(dy) * 1.25 ? (dx < 0 ? 1 : -1) : undefined;
}
