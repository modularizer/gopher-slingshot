/** Map the visible pull to a target-independent surface distance. */
/** A full lap of the Earth: a shot can fly past the far side, so the cap is the whole circumference. */
const globeLimit = 40_007_862;
const metersPerMile = 1609.344;
const [wholeMiles, tenths, hundredths, thousandths] = [0, 1, 2, 3].map(
  (maximumFractionDigits) => new Intl.NumberFormat(undefined, { maximumFractionDigits }),
) as [Intl.NumberFormat, Intl.NumberFormat, Intl.NumberFormat, Intl.NumberFormat];

export function requestedRange(rangeTier: number, pull: number): number {
  return Math.min(rangeTier, globeLimit) * (Math.max(0, Math.min(100, pull)) / 100);
}

export function displayRange(meters: number): string {
  const miles = meters / metersPerMile;
  if (miles > 0 && miles < 0.001) return "<0.001 mi";
  const format =
    miles < 1 ? thousandths : miles < 10 ? hundredths : miles < 100 ? tenths : wholeMiles;
  return format.format(miles) + " mi";
}

/** Ignore tilt chatter around level so holding a horizontal phone doesn't switch to digging. */
export function launchElevationFromTilt(previous: number, reading: number): number {
  return Math.abs(reading) >= 6 ? reading : previous;
}
