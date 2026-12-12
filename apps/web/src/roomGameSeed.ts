/** Versioned course identity built from the agreed lobby epoch and shared settings. */
import type { RoomState } from "./room";
import { randomizedCourseSeed } from "./roomCourseVariety";
import { dailySeed } from "./lobbyCourse";
import { hashSeed } from "./seededRandom";
import { difficultyOf, difficultyRules } from "./roomDifficulty";
import { resultDelaysFor } from "./resultDelays";
import { defaultRoundGlobeMode } from "./roundGlobeMode";
import { defaultPlaceDisplay } from "./placeDisplay";

/** A readable ID, distinct from the 32-bit course seed (which can collide). */
export function lobbyGameId(state: RoomState): string {
  return [state.code, state.lobbyOpenedAt ?? 0, state.lobbyCycle ?? 0].join(":");
}

/** Fixed field order and normalized defaults; no local clock, GPS, or roster churn. */
export function gameSeedInput(state: RoomState): string {
  const difficulty = difficultyOf(state);
  const compass = state.compassRules ?? difficultyRules(difficulty).compass;
  const display = state.placeDisplay ?? defaultPlaceDisplay;
  const delays = resultDelaysFor(state);
  return JSON.stringify([
    "gopher-course-v1",
    lobbyGameId(state),
    state.modeId,
    state.originId,
    state.rounds,
    state.blind,
    state.toleranceDegrees,
    state.allowPlayerOrigins ?? false,
    difficulty,
    compass.heading,
    compass.map,
    state.shotMode ?? "both",
    state.compassAllowed ?? null,
    state.turnSeconds ?? 0,
    display.target,
    display.origin,
    delays.globeSeconds,
    delays.podiumSeconds,
    state.roundGlobeMode ?? defaultRoundGlobeMode,
  ]);
}

/** Daily courses and explicit replay links keep their published seed. */
export function roomGameSeed(state: RoomState, explicitSeed?: number): number {
  return (
    dailySeed(state.dailyCourse) ??
    explicitSeed ??
    randomizedCourseSeed(state, hashSeed(gameSeedInput(state)))
  );
}
