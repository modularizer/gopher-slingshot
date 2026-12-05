/** The attendant pulls to the detent, fires the wheel once, then lets the lever return. */
export const leverDetentMs = 430;
export const leverReturnMs = 1150;

function ease(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

export function leverPullAmount(elapsedMs: number): number {
  if (elapsedMs <= leverDetentMs) return ease(elapsedMs / leverDetentMs);
  return 1 - ease((elapsedMs - leverDetentMs - 130) / (leverReturnMs - leverDetentMs - 130));
}
