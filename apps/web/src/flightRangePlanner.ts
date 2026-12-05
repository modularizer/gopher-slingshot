/** Invert the game’s landing distance using only origin, heading, launcher and requested range. */
import type { GeoPoint } from "@gopher/engine";
import { previewAim, type PreviewLauncher } from "./aimPreview";

export interface RangeSearch {
  origin: GeoPoint;
  launcher: PreviewLauncher;
  heading: number;
  meters: number;
}

export interface PlannedFlight {
  elevation: number;
  /** Percentage, as used by the launch animation and UI. */
  power: number;
  meters: number;
}

export type RangeResult =
  { plan: PlannedFlight; nearest?: never } | { plan?: never; nearest: PlannedFlight | undefined };

const angles = [38, 48, 29, 59, 20, 70, 10, 80] as const;
const powers = [0.05, 0.18, 0.36, 0.57, 0.76, 0.9, 1] as const;

function tolerance(goal: number): number {
  return Math.max(0.75, goal * 0.003);
}

function withinRange(meters: number, goal: number): boolean {
  return Math.abs(meters - goal) <= tolerance(goal);
}

/**
 * A slingshot cannot out-range its label: if the plan lands past the request, ease the power
 * back until it lands at or just under it. Undefined when no such shot is close enough.
 */
function capBelow(search: RangeSearch, plan: PlannedFlight): PlannedFlight | undefined {
  const { origin, launcher, heading, meters: goal } = search;
  if (plan.meters <= goal) return plan;
  let low = plan.power * 0.97;
  let high = plan.power;
  let best: PlannedFlight | undefined;
  for (let i = 0; i < 24; i++) {
    const power = (low + high) / 2;
    const { rangeMeters: distance } = previewAim(origin, launcher, heading, plan.elevation, power);
    if (distance !== null && distance <= goal) {
      if (!best || distance > best.meters)
        best = { elevation: plan.elevation, power, meters: distance };
      low = power;
    } else high = power;
  }
  return best && goal - best.meters <= tolerance(goal) ? best : undefined;
}

/** Search bracket even when higher force stops landing (terrain, prolonged orbit or escape). */
function refine(
  read: (power: number) => number | null,
  a: number,
  b: number,
  initial: number,
  goal: number,
): boolean {
  let low = a;
  let high = b;
  const increasing = initial < goal;
  for (let i = 0; i < 15; i++) {
    const center = (low + high) / 2;
    const sampled = read(center);
    if (sampled !== null && withinRange(sampled, goal)) return true;
    if (sampled !== null && sampled < goal === increasing) low = center;
    else high = center;
  }
  return false;
}

function bracket(a: number | null, b: number | null, goal: number): a is number {
  return a !== null && (b === null || (a - goal) * (b - goal) < 0);
}

function searchPowers(read: (power: number) => number | null, meters: number): void {
  let previous = 0;
  let previousRange: number | null = 0;
  for (const power of powers) {
    const distance = read(power);
    if (distance !== null && withinRange(distance, meters)) return;
    if (
      bracket(previousRange, distance, meters) &&
      refine(read, previous, power, previousRange, meters)
    )
      return;
    previous = power;
    previousRange = distance;
  }
}

/** No access to the round's target. Failed searches return an actual sampled landing. */
export function planFlight(search: RangeSearch): RangeResult {
  const { origin, launcher, heading, meters } = search;
  if (!(meters > 0) || !Number.isFinite(meters)) return { nearest: undefined };
  let nearest: PlannedFlight | undefined;
  const error = (distance: number): number => Math.abs(distance - meters);
  for (const elevation of angles) {
    function read(fraction: number): number | null {
      const power = fraction * 100;
      const { rangeMeters: distance } = previewAim(origin, launcher, heading, elevation, power);
      if (distance !== null && (!nearest || error(distance) < error(nearest.meters)))
        nearest = { elevation, power, meters: distance };
      return distance;
    }
    searchPowers(read, meters);
    if (nearest && withinRange(nearest.meters, meters)) {
      const capped = capBelow(search, nearest);
      if (capped) return { plan: capped };
    }
  }
  return { nearest };
}
