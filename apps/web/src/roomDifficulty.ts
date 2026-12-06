/** One room-wide preset controls aiming aids, never scoring or trajectory physics. */
import { compassCodeOf, isCompassCode, type CompassCode, type CompassRules } from "./compassPolicy";

export const difficultyChoices = [
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
  { id: "expert", label: "Expert" },
] as const;

export type Difficulty = (typeof difficultyChoices)[number]["id"];
export const defaultDifficulty = "easy" satisfies Difficulty;
type GlobeAid = "reveal" | "explore" | "off";

interface DifficultyRules {
  compass: CompassRules;
  globe: GlobeAid;
}

const aids: Record<Difficulty, DifficultyRules> = {
  easy: { compass: { heading: true, map: true }, globe: "reveal" },
  medium: { compass: { heading: true, map: true }, globe: "explore" },
  hard: { compass: { heading: true, map: false }, globe: "off" },
  expert: { compass: { heading: false, map: false }, globe: "off" },
};

export function isDifficulty(value: unknown): value is Difficulty {
  return difficultyChoices.some(({ id }) => id === value);
}

export function difficultyRules(level: Difficulty): DifficultyRules {
  return aids[level];
}

export function difficultyOf(state: {
  difficulty?: Difficulty | undefined;
  compassRules?: CompassRules | undefined;
}): Difficulty {
  if (isDifficulty(state.difficulty)) return state.difficulty;
  return state.compassRules
    ? legacyDifficulty(compassCodeOf(state.compassRules))
    : defaultDifficulty;
}

function legacyDifficulty(code: CompassCode): Difficulty {
  if (code === "nc") return "expert";
  return code === "hc" ? "hard" : "easy";
}

/** Existing compass codes still identify the closest preset when supplied by an older link. */
export function parseDifficulty(value: unknown): Difficulty | undefined {
  return isDifficulty(value) ? value : isCompassCode(value) ? legacyDifficulty(value) : undefined;
}

/** Old peers still send compass flags. Do not erase Medium when those flags did not change. */
export function difficultyWithLegacy(current: Difficulty, compass: CompassRules): Difficulty {
  const code = compassCodeOf(compass);
  return code === compassCodeOf(difficultyRules(current).compass)
    ? current
    : legacyDifficulty(code);
}
