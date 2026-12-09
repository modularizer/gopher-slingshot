/** Bonus for a genuinely longer route that actually lands close to the target. */
import { earthCircumferenceMeters, shortGroundTrackMeters } from "./groundTrack";
import type { GeoPoint } from "./geometry";

export const longRouteScoringRule = "landing-v5" as const;
export const maximumLongRouteBonus = 1250;
const minimumRouteGap = earthCircumferenceMeters * 0.05;
const fullCreditRouteGap = earthCircumferenceMeters * 0.15;

/** Use unwrapped ground distance, not shortest displacement or requested pull distance. */
export function scoreLongRoute(
  origin: GeoPoint,
  target: GeoPoint,
  traveled: number,
  missMeters: number,
): number {
  const short = shortGroundTrackMeters(origin, target);
  const long = earthCircumferenceMeters - short;
  const gap = long - short;
  if (short < 1 || gap <= minimumRouteGap) return 0;
  const rangeWindow = Math.min(long * 0.05, gap / 3);
  if (Math.abs(traveled - long) > rangeWindow) return 0;
  const closeWindow = Math.min(short * 0.2, 1_000_000);
  const closeness = Math.max(0, 1 - missMeters / closeWindow);
  const distinction = Math.min(1, (gap - minimumRouteGap) / (fullCreditRouteGap - minimumRouteGap));
  return Math.round(maximumLongRouteBonus * closeness * distinction);
}
