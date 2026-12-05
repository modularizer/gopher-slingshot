/** Small deterministic theatrical gestures that can play independently at every stop. */
export type TurntableReaction = "celebrate" | "sulk" | "jump" | "twist" | "roll";
export type TurntableTrick = Extract<TurntableReaction, "jump" | "twist" | "roll">;
const tricks: readonly TurntableTrick[] = ["jump", "twist", "roll"];

export function nextTrick(index: number): TurntableTrick {
  return tricks[index % tricks.length] ?? "jump";
}

function smoother(p: number): number {
  return p * p * (3 - 2 * p);
}

function hump(t: number): number {
  return Math.sin(Math.PI * t);
}

export const reactionSeconds: Record<TurntableReaction, number> = {
  celebrate: 1.55,
  sulk: 2.25,
  jump: 0.93,
  twist: 1.02,
  roll: 1.24,
};

export function turntableFrame(kind: TurntableReaction, phase: number) {
  const t = Math.min(1, Math.max(0, phase));
  const raised = hump(t);
  const spin = smoother(t) * Math.PI * 2;
  switch (kind) {
    case "celebrate":
      return {
        clip: "Cheer",
        frame: t,
        hop: 0.18 * raised ** 2,
        yaw: 0,
        roll: 0,
        slump: 0,
      };
    case "sulk":
      return {
        clip: "Idle",
        frame: 0.16,
        hop: -0.075 * raised ** 2,
        yaw: -0.32 * raised,
        roll: -0.18 * raised,
        slump: raised,
      };
    case "jump":
      return {
        clip: "PopOut",
        frame: 0.14 + t * 0.69,
        hop: 0.62 * raised,
        yaw: 0,
        roll: 0,
        slump: 0,
      };
    case "twist":
      return {
        clip: "Airplane",
        frame: 0.2 + t * 0.42,
        hop: 0.44 * raised,
        yaw: spin,
        roll: 0.23 * raised,
        slump: 0,
      };
    case "roll":
      return {
        clip: "Cannonball",
        frame: 0.3,
        hop: 0.68 * raised,
        yaw: 0,
        roll: spin,
        slump: 0,
      };
  }
}

/** Each roster position has a distinct cadence and a staggered first blink. */
export function turntableBlinkPeriod(index: number): number {
  return 3.15 + ((index * 9) % 20) * 0.17;
}

export function turntableBlink(index: number, elapsed: number): number | undefined {
  const period = turntableBlinkPeriod(index);
  const phase = (elapsed + ((index * 13) % 20) * 0.137) % period;
  const blink = (phase - 0.34) / 0.22;
  return blink >= 0 && blink < 1 ? blink : undefined;
}
