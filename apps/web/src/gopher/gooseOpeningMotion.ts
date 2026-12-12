/** The in-world inspection happens before the physical replay begins. */
export const inspectionStampAt = 1.45;
export const inspectionExitAt = 3.45;

function ramp(from: number, to: number, t: number): number {
  const k = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
}

export function gooseOpeningMotion(seconds: number) {
  const arrival = ramp(0, 0.82, seconds);
  const exit = ramp(2.22, inspectionExitAt, seconds);
  const stamp =
    ramp(1.04, inspectionStampAt, seconds) - ramp(inspectionStampAt + 0.02, 1.78, seconds);
  const wait = ramp(0.78, 1.04, seconds) - ramp(1.77, 2.1, seconds);
  return {
    arrival,
    exit,
    stamp,
    wait,
    step: Math.sin(seconds * 19) * (1 - arrival + (1 - exit) * ramp(2.14, 2.42, seconds)),
    stamped: seconds >= inspectionStampAt,
    finished: seconds >= inspectionExitAt,
  };
}

/** Do not skip the walk or stamp if the first visible frame was slow to render. */
export function advanceGooseOpening(last: number, delta: number): number {
  return Math.min(inspectionExitAt, last + Math.max(0, Math.min(0.16, delta)));
}
