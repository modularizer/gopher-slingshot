/** Find eligible local spotlight stops without removing occupied figures from the stage. */
import { costumes } from "./costumes";
import { closestStop, wrapStop } from "./turntableMotion";

/** Maps are scoped to other players; your own locked costume is still focusable. */
export function focusableCostume(index: number, occupied?: ReadonlySet<string>): boolean {
  const entry = costumes[index];
  return Boolean(entry && !occupied?.has(entry.id));
}

/** Find the first allowed stop at or after the proposed stop in this direction. */
export function findSpotlight(
  start: number,
  direction: number,
  count: number,
  allows: (index: number) => boolean,
): number | undefined {
  for (let offset = 0; offset < count; offset++) {
    const index = wrapStop(start + offset * direction, count);
    if (allows(index)) return index;
  }
  return undefined;
}

/** Keep browsing a valid stop; fall back to the actual lock, then room assignment/preferences. */
export function wardrobeSpotlight(
  browsed: number | undefined,
  priorities: readonly (string | undefined)[],
  occupied?: ReadonlySet<string>,
): number | undefined {
  if (browsed !== undefined && focusableCostume(browsed, occupied)) return browsed;
  const allows = (index: number): boolean => focusableCostume(index, occupied);
  for (const id of priorities) {
    const index = costumes.findIndex((entry) => entry.id === id);
    if (allows(index)) return index;
  }
  return findSpotlight(0, 1, costumes.length, allows);
}

/** Do not let a stationary finger hold a claimed figure centered during a drag. */
export function dragSpotlight(
  position: number,
  from: number,
  count: number,
  allows: (index: number) => boolean,
): number {
  const center = Math.round(position);
  if (allows(wrapStop(center, count))) return position;
  const direction = position >= closestStop(position, from, count) ? 1 : -1;
  const next = findSpotlight(center, direction, count, allows);
  return closestStop(position, next ?? from, count);
}
