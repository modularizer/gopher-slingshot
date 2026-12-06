/** Normalized beats shared by prop effects and the lobby's existing cast. */
import { MathUtils } from "three";

export type FightKind = "pillow" | "food" | "snowball";
type FightRole = "thrower" | "receiver";
export const releaseBeat = 0.3;
export const contactBeat = 0.49;

const curve = (time: number, start: number, end: number): number =>
  MathUtils.smoothstep(time, start, end);

function pulse(time: number, start: number, peak: number, settle: number): number {
  return curve(time, start, peak) * (1 - curve(time, peak, settle));
}

export function fightPose(kind: FightKind, time: number, role: FightRole) {
  const face = curve(time, 0.015, 0.2) * (1 - curve(time, 0.73, 0.97));
  if (role === "thrower") {
    const windup = pulse(time, 0.12, 0.26, 0.36);
    const toss = pulse(time, 0.26, 0.33, 0.59);
    const chuckle = pulse(time, 0.56, 0.66, 0.89);
    return {
      turn: face,
      lean: toss,
      flinch: 0,
      lift: -0.04 * windup + 0.09 * toss + 0.028 * chuckle,
    };
  }
  const recoil = pulse(time, contactBeat - 0.019, contactBeat + 0.055, 0.72);
  const dodge = kind === "snowball" ? pulse(time, 0.38, 0.49, 0.66) : 0.15 * recoil;
  const recover = pulse(time, 0.68, 0.78, 0.93);
  return {
    turn: face * 0.72,
    lean: Math.max(recoil, dodge),
    flinch: recoil,
    lift: 0.05 * recover - 0.12 * dodge,
  };
}
