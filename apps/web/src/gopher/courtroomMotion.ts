/** Slow court procedure deliberately makes a one-point appeal a terrible hourly wage. */
import { MathUtils } from "three";

function ramp(from: number, to: number, time: number): number {
  return MathUtils.smoothstep(time, from, to);
}
function pulse(on: number, peak: number, off: number, time: number): number {
  return ramp(on, peak, time) * (1 - ramp(peak, off, time));
}

export const courtStrikeSeconds = 15.45;
export const courtEndSeconds = 16.31;

export function courtMotion(time: number) {
  const papers = ramp(0.5, 1.9, time) * (1 - ramp(4.4, 5.18, time));
  const page = ramp(2.72, 3.19, time) * (1 - ramp(3.25, 3.95, time));
  const stamp = Math.max(pulse(5.01, 5.65, 6.27, time), pulse(6.31, 6.63, 7.04, time));
  const sniff = ramp(7.94, 8.93, time) * (1 - ramp(9.55, 10.62, time));
  const swipe = ramp(10.32, 10.71, time) * (1 - ramp(11.5, 12.02, time));
  const lift = ramp(12.41, 13.34, time) * (1 - ramp(15.21, courtStrikeSeconds, time));
  const hold = ramp(12.22, 12.72, time);
  const judgy = ramp(15.61, 16.21, time);
  return {
    papers,
    page,
    stamp,
    arriving: ramp(7.1, 8.24, time),
    sniff,
    swipe,
    pocket: ramp(10.73, 11.58, time),
    lift,
    hold,
    judgy,
  };
}
