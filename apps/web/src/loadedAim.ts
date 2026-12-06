/** A committed phone pull freezes the aim, but never freezes the live viewing direction. */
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
