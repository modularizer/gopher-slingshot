/** A committed dig freezes aim even when the phone tilts up to inspect it. */
import { launchElevationFromTilt } from "./rangeIntent";
export interface AimDirection {
  heading: number;
  elevation: number;
}

export interface LoadedAim extends AimDirection {
  round: number;
}

export function aimForRound(loaded: LoadedAim | undefined, round: number | undefined) {
  return loaded?.round === round ? loaded : undefined;
}

/** Regrabbing an already loaded sling changes only the range. Full unload reopens aiming. */
export function aimAfterPull(
  loaded: LoadedAim | undefined,
  round: number,
  direction: AimDirection,
  power: number,
): LoadedAim | undefined {
  return power > 0 ? (aimForRound(loaded, round) ?? { ...direction, round }) : undefined;
}

/** A loaded air shot can tilt into Dig, but a loaded dig stays locked until unloaded. */
export function aimAfterTilt(
  loaded: LoadedAim | undefined,
  round: number | undefined,
  reading: number,
): LoadedAim | undefined {
  const aim = aimForRound(loaded, round);
  if (!aim || aim.elevation < 0) return loaded;
  return launchElevationFromTilt(aim.elevation, reading) < 0 ? undefined : loaded;
}
