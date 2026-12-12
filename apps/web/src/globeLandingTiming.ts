/** Traverse Earth first, then stage the nose and the camera-glass wipe before pulling back. */
const fade = (start: number, end: number, t: number): number => {
  const u = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return u * u * (3 - 2 * u);
};

export const landingFlybySeconds = 7.08;

export function globeLandingBeat(t: number) {
  return {
    orbit: fade(0, 1.35, t),
    descent: fade(0.4, 2.21, t),
    local: fade(1.28, 2.17, t),
    peek: fade(2.18, 2.63, t) * (1 - fade(3.45, 3.89, t)),
    mist: fade(2.69, 3.22, t) * (1 - fade(4.94, 5.46, t)),
    wipe: fade(3.79, 4.78, t),
    paw: fade(3.67, 3.97, t) * (1 - fade(4.67, 5.09, t)),
    retreat: fade(5.12, landingFlybySeconds, t),
  };
}
