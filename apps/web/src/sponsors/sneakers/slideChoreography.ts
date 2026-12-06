/** Deterministic moonwalk poses and edit points for the wardrobe-stage sneaker cameo. */
const clamp = (t: number): number => Math.min(1, Math.max(0, t));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const sneakerSeconds = 8.3;
export const slideBegins = 3.06;
export const slideEnds = 5.91;

function smooth(start: number, end: number, t: number): number {
  const x = clamp((t - start) / (end - start));
  return x * x * (3 - 2 * x);
}

export function sneakerPose(t: number) {
  const spin = smooth(2.64, slideBegins + 0.18, t);
  const ashamed = smooth(6.05, 7.11, t);
  const rolling = clamp((t - slideBegins) / (slideEnds - slideBegins));
  // Accelerate by degrees: the first slide looks deliberate before he realizes he can't stop.
  const x = Math.pow(rolling, 1.49) * 2.78;
  const pop = Math.sin(smooth(1.72, 2.53, t) * Math.PI);
  const flight = Math.sin(smooth(5.76, 6.26, t) * Math.PI);
  const floor = -0.315 * smooth(5.92, 6.27, t);
  const recoil = Math.sin(smooth(6.16, 6.62, t) * Math.PI);
  return {
    x: x + 0.3 * smooth(5.91, 6.38, t),
    y: 0.021 + floor + flight * 0.1 + pop * 0.037,
    z: 3.21 + 0.13 * rolling + 0.23 * smooth(5.89, 6.43, t),
    yaw: mix(0.14 - spin * 1.4, 0.37, ashamed),
    lean: (2 * rolling - 1) * 0.075 * spin - flight * 0.3 + recoil * 0.16,
    ashamed,
    panic: smooth(4.2, 5.65, t) * (1 - smooth(6.21, 6.65, t)),
    rolling,
  };
}

export function sneakerStep(t: number, side: number) {
  const offset = side < 0 ? 0 : 0.5;
  const turn = smooth(2.65, 3.24, t) * (1 - smooth(5.73, 6.17, t));
  const cycle = (((Math.max(0, t - slideBegins) * 1.77 + offset) % 1) + 1) % 1;
  const plant = clamp(cycle / 0.57);
  const isLifted = cycle > 0.57;
  const lifted = Math.sin(Math.PI * clamp((cycle - 0.57) / 0.43));
  const translation = isLifted ? Math.cos(Math.PI * ((cycle - 0.57) / 0.43)) : -1 + 2 * plant;
  const showOff = side > 0 ? Math.sin(Math.PI * smooth(0.44, 1.33, t)) : 0;
  const startled = Math.sin(smooth(5.83, 6.33, t) * Math.PI);
  const landing = Math.sin(smooth(6.01, 6.47, t) * Math.PI);
  return {
    x: side * (0.008 * turn + 0.032 * startled),
    y: (isLifted ? 0.045 * lifted : 0.009 * plant) * turn + 0.026 * showOff + startled * 0.091,
    z: translation * 0.088 * turn + showOff * 0.07 + side * landing * 0.093,
    pitch: (isLifted ? 0.36 * lifted : -0.11 * plant) * turn - 0.21 * showOff + 0.58 * startled,
  };
}
