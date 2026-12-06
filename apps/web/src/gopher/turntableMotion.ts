/** Wrapped stop math shared by drag, keyboard selection, and the rotating stage. */
export function wrapStop(index: number, count: number): number {
  return ((index % count) + count) % count;
}

/** Move by the shorter arc and retain the exact requested numbered stop. */
export function closestStop(current: number, index: number, count: number): number {
  const turn = Math.round((current - index) / count);
  return index + turn * count;
}

export function dragStops(start: number, horizontal: number, width: number): number {
  return start - (horizontal / Math.max(50, width)) * 6.8;
}

/** Exponential easing uses elapsed seconds so touch and keyboard behave at every refresh rate. */
export function approachStop(current: number, goal: number, seconds: number): number {
  if (Math.abs(goal - current) < 0.001) return goal;
  return current + (goal - current) * (1 - Math.exp(-11 * seconds));
}

/** Uniform draw from every costume except the currently selected one. */
export function randomStop(current: number, count: number, sample: number): number {
  if (count < 2) return current;
  return wrapStop(current + 1 + Math.floor(sample * (count - 1)), count);
}

/** A random spin travels a full revolution before its final numbered stop. */
export function fullSpinGoal(position: number, index: number, count: number): number {
  return index + (Math.ceil((position - index) / count) + 1) * count;
}

export function spinPosition(start: number, goal: number, progress: number): number {
  const t = Math.min(1, Math.max(0, progress));
  return start + (goal - start) * (1 - (1 - t) ** 3);
}

export const compactSeatRadius = 2;
export const compactWardrobeQuery = "(max-width: 600px), (pointer: coarse) and (max-width: 950px)";

/** Five positions travel around the front even when the roster wraps or spins. */
export function compactSeatOffset(
  position: number,
  index: number,
  count: number,
): number | undefined {
  const front = Math.round(position);
  const stop = closestStop(front, index, count);
  return Math.abs(stop - front) <= compactSeatRadius ? stop - position : undefined;
}

/** Spotlight first, then both nearest neighbors before the outer seats. */
export function turntableDetailWindow(index: number, count: number, radius: number): number[] {
  const offsets = [0];
  for (let distance = 1; distance <= radius; distance++) offsets.push(distance, -distance);
  return [...new Set(offsets.map((offset) => wrapStop(index + offset, count)))];
}

/** Only the nearest seat grows as it enters the handheld spotlight. */
export function compactSpotlightScale(position: number, index: number, count: number): number {
  const distance = Math.abs(closestStop(position, index, count) - position);
  const strength = Math.max(0, 1 - 2 * distance);
  return 1 + 0.27 * strength * strength * (3 - 2 * strength);
}
