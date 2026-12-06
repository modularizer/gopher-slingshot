/** Hand-timed dirt-mint beats relative to Jerry's touchdown, in seconds. */
export const DIG_CAMEO_EXTRA_SECONDS = 1.55;
export const mintEntrySeconds = -0.44;
export const mintSettlesSeconds = 0.42;
export const mintFlickSeconds = 0.91;
export const mintContactSeconds = 1.16;
export const mintBouncesSeconds = 1.86;
export const mintEndSeconds = 2.32;

/** Smooth in/out motion so scrubbing works even before the gag starts. */
export function mintEase(from: number, to: number, elapsed: number): number {
  const t = Math.max(0, Math.min(1, (elapsed - from) / (to - from)));
  return t * t * (3 - 2 * t);
}
