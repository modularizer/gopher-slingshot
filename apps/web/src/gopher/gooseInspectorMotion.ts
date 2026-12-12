/** A cold-open failure: the live aiming scene already did the inspection. */
import { springCatchAt, springLaunchAt } from "./gooseCrashAftershock";

export const gooseSnap = 0.77;
export const gooseFailSign = 7.08;
export const gooseDuration = 9.25;
export const gooseReducedDuration = 2.9;

function smooth(from: number, to: number, time: number): number {
  const f = Math.max(0, Math.min(1, (time - from) / (to - from)));
  return f * f * (3 - 2 * f);
}

export function gooseInspectorMotion(t: number) {
  const retreat = smooth(gooseSnap, 1.3, t);
  const recover = smooth(1.78, 2.97, t);
  const suspicion = smooth(2.64, 3.5, t) - smooth(4.04, 4.33, t);
  const followSpring = smooth(springLaunchAt, 4.65, t) - smooth(5.78, springCatchAt, t);
  const bonk = smooth(springCatchAt - 0.06, springCatchAt + 0.15, t) - smooth(6.41, 6.96, t);
  const stamp = smooth(6.73, gooseFailSign, t);
  const cameraLook = smooth(7.08, 7.68, t);
  const honkCycle = Math.sin(t * 16) ** 2;
  const calling = smooth(7.6, 7.75, t) - smooth(8.74, 9.05, t);
  return {
    step: Math.sin(t * 24) * (retreat * (1 - recover) * 0.55 + bonk * 0.9),
    retreat,
    recover,
    suspicion,
    followSpring,
    bonk,
    stamp,
    cameraLook,
    honk: Math.max(calling, bonk) * honkCycle,
    release: Math.min(-0.0001, t - gooseSnap),
    crash: t - gooseSnap,
    pull: 0.62 + smooth(0, gooseSnap - 0.04, t) * 0.36,
  };
}
