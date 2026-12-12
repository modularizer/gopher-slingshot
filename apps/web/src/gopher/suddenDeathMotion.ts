/** Deterministic two-penalty choreography, in seconds and pitch metres. */
export const shootoutEnd = 8.9;
export const firstBoot = 1.83;
export const saveBeat = 2.58;
export const secondBoot = 5.74;
export const goalBeat = 6.52;
export const fullTime = 7.92;
export const penaltyZ = 1.25;
export const goalZ = -2.65;
const ground = 0.176;

export const smooth = (a: number, b: number, t: number): number => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

function kickMotion(t: number, start: number, boot: number) {
  return {
    run: smooth(start, boot, t),
    foot:
      -0.47 * smooth(boot - 0.27, boot - 0.09, t) +
      1.62 * smooth(boot - 0.1, boot + 0.1, t) -
      1.15 * smooth(boot + 0.15, boot + 0.54, t),
    settle: smooth(boot + 0.16, boot + 0.59, t),
  };
}

const penalties = {
  first: {
    boot: firstBoot,
    impact: saveBeat,
    approach: 0.81,
    rest: 3.76,
    x: -0.69,
    sx: -1.15,
    z: 0.53,
    sz: 3.45,
    bounce: 1.21,
    spin: -15,
  },
  second: {
    boot: secondBoot,
    impact: goalBeat,
    approach: 4.92,
    rest: 7.42,
    x: 1.58,
    sx: 0.43,
    z: 0,
    sz: -0.74,
    bounce: 0.12,
    spin: 6,
  },
} as const;
export const changeEnds = 4.14;

export function shootoutMotion(t: number) {
  const second = t >= changeEnds;
  const shot = second ? penalties.second : penalties.first;
  const flight = Math.min(1, Math.max(0, (t - shot.boot) / (shot.impact - shot.boot)));
  const roll = smooth(shot.impact, shot.rest, t);
  return {
    second,
    kick: kickMotion(t, shot.approach, shot.boot),
    dive: smooth(shot.impact - 0.36, shot.impact + 0.08, t),
    rise: smooth(shot.impact + 0.38, shot.impact + 1.09, t),
    shake: t >= goalBeat ? Math.max(0, 1 - (t - goalBeat) * 2) : 0,
    cheer: smooth(6.88, 7.74, t),
    sulk: smooth(2.93, 3.61, t) - smooth(3.82, changeEnds, t),
    ball: {
      x: flight * shot.x + roll * shot.sx,
      z: penaltyZ + flight * (goalZ - penaltyZ + shot.z) + roll * shot.sz,
      y:
        ground +
        0.83 * Math.sin(flight * Math.PI * 0.62) * (1 - roll) +
        roll * (1 - roll) * shot.bounce,
      spin: 8 * flight + shot.spin * roll,
    },
  };
}
