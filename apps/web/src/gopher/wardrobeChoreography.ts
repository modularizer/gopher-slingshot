/** Wardrobe beats are elapsed-time poses; they do not touch the shot or equipped state. */
export type WardrobeSlot = "head" | "chest" | "paw" | "special";
export type WardrobeMove = "fit" | "twirl" | "toss" | "celebrate";

export const wardrobeMoveMs: Record<WardrobeMove, number> = {
  fit: 820,
  twirl: 1060,
  toss: 1260,
  celebrate: 970,
};

const clamp = (n: number): number => Math.max(0, Math.min(1, n));
const ease = (n: number): number => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const lift = (n: number): number => Math.max(0, Math.sin(Math.PI * clamp(n)));

function stance(move: WardrobeMove, t: number, slot: WardrobeSlot) {
  const turn = move === "twirl" ? Math.PI * 2 * ease(t) : 0;
  const checks = move === "fit" ? Math.sin(t * 2 * Math.PI) * lift(t) * 0.73 : 0;
  const airborne = move === "twirl" || move === "celebrate" ? lift(t) ** 2 * 0.12 : 0;
  const fits: Record<WardrobeSlot, string> = {
    paw: "Wave",
    head: "Land",
    chest: "Cheer",
    special: "Cheer",
  };
  const clip = move === "fit" ? fits[slot] : move === "toss" ? "Wave" : "Cheer";
  const strength = { toss: 0.67, fit: 0.52, twirl: 0.72, celebrate: 0.72 };
  return { yaw: turn + checks, y: airborne, clip, progress: strength[move] * lift(t) };
}

export function wardrobeFrame(move: WardrobeMove, millis: number, slot: WardrobeSlot) {
  const t = clamp(millis / wardrobeMoveMs[move]);
  const arc = clamp((t - 0.12) / 0.6);
  return {
    ...stance(move, t, slot),
    token: {
      visible: move === "toss" && arc > 0 && arc < 1,
      x: -0.41 + 0.23 * arc,
      y: 0.56 + 0.55 * 4 * arc * (1 - arc) - arc * 0.04,
      spin: 0.34 + arc * Math.PI * 4,
      size: 0.48 + 0.52 * ease(arc * 7) * ease((1 - arc) * 6),
    },
    sparkle: move === "toss" ? lift((t - 0.71) / 0.29) : lift(t),
    caught: move === "toss" && t >= 0.72,
    done: t >= 1,
  };
}
