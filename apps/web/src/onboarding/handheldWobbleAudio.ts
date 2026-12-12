/** Turn accepted shake impulses into one synchronized, rate-limited bounce cue. */
import type { CueId } from "../audio/cueIds";

type WobbleCue = Extract<CueId, "wobble_jolt" | "wobble_sustain">;
const staleMs = 350;
const cooldownMs = 490;
const strongImpulse = 0.095;

export function handheldWobbleAudio(delayMs: number, play: (cue: WobbleCue, gain: number) => void) {
  let pending: { at: number; strength: number } | undefined;
  let lastPlayed = -Infinity;
  return {
    impact(strength: number, now: number): void {
      if (pending || now < lastPlayed + cooldownMs) return;
      pending = { at: now + delayMs, strength };
    },
    frame(now: number, enabled: boolean): void {
      if (!pending || now < pending.at) return;
      const { at, strength } = pending;
      pending = undefined;
      if (!enabled || now > at + staleMs) return;
      lastPlayed = now;
      const sustained = strength >= strongImpulse;
      play(sustained ? "wobble_sustain" : "wobble_jolt", sustained ? 0.55 : 0.38);
    },
    reset(): void {
      pending = undefined;
      lastPlayed = -Infinity;
    },
  };
}
