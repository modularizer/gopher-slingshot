/** A committed phone pull freezes aim within its mode, but never freezes live viewing. */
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

/** An intentional tilt across the horizon selects the other mode, even after loading a shot. */
export function aimAfterTilt(
  loaded: LoadedAim | undefined,
  round: number | undefined,
  reading: number,
): LoadedAim | undefined {
  const aim = aimForRound(loaded, round);
  if (!aim) return loaded;
  const next = launchElevationFromTilt(aim.elevation, reading);
  const wasDigging = aim.elevation < 0;
  return next < 0 === wasDigging ? loaded : undefined;
}
