/** Gags are optional under reduced motion, data saver, or an explicitly small memory tier. */
interface DeviceBudget {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

export function canPrepareGag(
  device: DeviceBudget,
  reducedMotion: boolean,
  hidden: boolean,
): boolean {
  return (
    !reducedMotion &&
    !hidden &&
    device.connection?.saveData !== true &&
    (device.deviceMemory === undefined || device.deviceMemory > 2)
  );
}

export function allowOptionalGag(reducedMotion: boolean): boolean {
  return canPrepareGag(navigator as Navigator & DeviceBudget, reducedMotion, document.hidden);
}

/** Small procedural props on the existing stage; no video or extra exterior set. */
export function isLightReplayGag(id: string): boolean {
  return [
    "fizz",
    "mint",
    "sandwich",
    "rind",
    "tunnel-work-crew",
    "tunnel-wrong-turn",
    "tunnel-minecart",
  ].includes(id);
}
