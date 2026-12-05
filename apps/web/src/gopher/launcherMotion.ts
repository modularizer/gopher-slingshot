/** Per-launcher visual timing and pose cues, separate from the shot simulation. */
export interface LaunchCue {
  clip: string;
  detachSeconds: number;
  duration: number;
  kick: number;
  frequency: number;
  windup: number;
  sideways: number;
  lift: number;
  stretch: number;
}

export const launcherIds = [
  "grass",
  "toothpick",
  "sapling",
  "neighborhood",
  "region",
  "country",
  "continent",
  "orbital",
  "planet",
] as const;
export type LauncherId = (typeof launcherIds)[number];

const CUES: Record<LauncherId, LaunchCue> = {
  grass: {
    clip: "Tumble",
    detachSeconds: 0.23,
    duration: 1.17,
    kick: 0.33,
    frequency: 21,
    windup: 0,
    sideways: -0.06,
    lift: 0.15,
    stretch: 0.46,
  },
  toothpick: {
    clip: "PopOut",
    detachSeconds: 0.11,
    duration: 0.86,
    kick: 0.19,
    frequency: 41,
    windup: 0,
    sideways: 0.025,
    lift: 0.12,
    stretch: 0.47,
  },
  sapling: {
    clip: "Airplane",
    detachSeconds: 0.27,
    duration: 1.26,
    kick: 0.29,
    frequency: 15,
    windup: 0.035,
    sideways: 0.08,
    lift: 0.27,
    stretch: 0.53,
  },
  neighborhood: {
    clip: "SupermanOne",
    detachSeconds: 0.15,
    duration: 0.95,
    kick: 0.16,
    frequency: 27,
    windup: 0,
    sideways: -0.035,
    lift: 0.15,
    stretch: 0.58,
  },
  region: {
    clip: "SupermanBoth",
    detachSeconds: 0.2,
    duration: 1.04,
    kick: 0.135,
    frequency: 18,
    windup: 0.025,
    sideways: 0,
    lift: 0.13,
    stretch: 0.61,
  },
  country: {
    clip: "Dive",
    detachSeconds: 0.1,
    duration: 0.83,
    kick: 0.07,
    frequency: 49,
    windup: 0,
    sideways: 0,
    lift: 0.09,
    stretch: 0.58,
  },
  continent: {
    clip: "Wingsuit",
    detachSeconds: 0.36,
    duration: 1.29,
    kick: 0.27,
    frequency: 15,
    windup: 0.21,
    sideways: 0,
    lift: 0.24,
    stretch: 0.62,
  },
  orbital: {
    clip: "BarrelRoll",
    detachSeconds: 0.4,
    duration: 1.32,
    kick: 0.065,
    frequency: 24,
    windup: 0.32,
    sideways: 0.11,
    lift: 0.22,
    stretch: 0.54,
  },
  planet: {
    clip: "Cannonball",
    detachSeconds: 0.46,
    duration: 1.43,
    kick: 0.31,
    frequency: 11,
    windup: 0.36,
    sideways: -0.08,
    lift: 0.31,
    stretch: 0.66,
  },
};

/** Resolve a game tier to the corresponding sculpt and animation data. */
export function launcherId(id: string): LauncherId {
  return launcherIds.find((value) => value === id) ?? "neighborhood";
}

/** Return launch presentation cues for a tier, without changing the shot state. */
export function launchCue(id: string): LaunchCue {
  return CUES[launcherId(id)];
}

export interface LauncherPose {
  pouchX: number;
  pouchY: number;
  pouchZ: number;
  recoil: number;
  action: number;
  bandTension: number;
  bandFlutter: number;
  returnProgress: number;
  forkLoad: number;
}

/** Sample a visual spring returning across the fork after the character leaves. */
function recoilPouchZ(after: number, pull: number, forkPlane: number, frequency: number): number {
  const releaseZ = 0.29;
  const equilibrium = releaseZ + (forkPlane - releaseZ) * Math.min(1, pull * 1.8);
  const amplitude = releaseZ - equilibrium;
  const angle = (24 + frequency * 0.23) * after;
  return (
    equilibrium +
    Math.exp(-after * 5.2) * (amplitude * Math.cos(angle) - pull * 0.17 * Math.sin(angle))
  );
}

/** Sample elastic travel, tier-specific windup, and recoil at any presentation time. */
export function launcherPose(
  cue: LaunchCue,
  power: number,
  releaseSeconds: number,
  forkPlane = 0.04,
): LauncherPose {
  const pull = Math.max(0, Math.min(1, power));
  // Let the first part of the pull take up slack; most of the travel comes at high power.
  const draw = pull ** 1.55;
  const firing = releaseSeconds >= 0;
  const s = Math.max(0, releaseSeconds - cue.windup);
  const snap = Math.min(1, s / (cue.detachSeconds - cue.windup));
  // First quarter of an elastic return: starts held, accelerates toward neutral.
  const held = firing ? Math.cos((snap * Math.PI) / 2) : 1;
  const after = Math.max(0, releaseSeconds - cue.detachSeconds);
  const wobble = Math.sin(after * cue.frequency) * Math.exp(-after * 7);
  const charge = cue.windup > 0 ? Math.sin(Math.PI * snap) : 0;
  const recoil = cue.kick * pull * (wobble + 0.38 * charge - 0.25 * held);
  return {
    pouchX: cue.sideways * (held * pull + wobble * 0.45),
    pouchY: 0.99 - 0.23 * draw * held + cue.lift * (charge * 0.3 + wobble * 0.7),
    pouchZ:
      releaseSeconds > cue.detachSeconds
        ? recoilPouchZ(after, pull, forkPlane, cue.frequency)
        : 0.29 + cue.stretch * 2.55 * draw * held,
    recoil,
    bandTension: Math.min(1, 0.08 + 0.92 * draw * held),
    bandFlutter: wobble * pull,
    returnProgress: 1 - held,
    forkLoad: draw * (held - 0.26 * wobble),
    action: firing ? releaseSeconds - cue.detachSeconds : -1,
  };
}
