/** A short insert on the replay clock, not on the engine or round clock. */

/** Let the parade play a full phrase before interrupting it. */
export const paradeScratchAt = 5.35;
/** The scratch, dejected exit and handoff back to the normal rescue get their own beat. */
export const paradeLandingSeconds = 10.1;

/** Hold the physical landing at contact while the actors move on their own clock. */
export function paradeFrame(seconds: number, at: number, duration: number) {
  const age = seconds - at;
  return {
    age,
    replaySeconds: seconds - Math.max(0, Math.min(age, duration)),
    playing: duration > 0 && age >= 0 && age < duration,
  };
}
