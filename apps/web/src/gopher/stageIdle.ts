/** Settle onto the idle clip's matching end pose and sleep between short blink windows. */
export const idleIntroSeconds = 3.4;
export const blinkCycle = 5.1;
export const blinkAt = 4.84;

export function aimIdleSeconds(elapsed: number): number {
  return elapsed < idleIntroSeconds ? elapsed : 0;
}

export function aimIdleDelay(
  elapsed: number,
  holding: boolean,
  reducedMotion: boolean,
): number | undefined {
  if (reducedMotion) return undefined;
  if (holding || elapsed < idleIntroSeconds) return 0;
  const phase = elapsed % blinkCycle;
  if (phase >= blinkAt) return 0;
  return (blinkAt - phase) * 1000;
}
