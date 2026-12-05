/** Room-selected timing for the shared round replay globe. */
import type { RoomState } from "./room";

export const defaultRoundGlobeMode = "sequential";
export type RoundGlobeMode = typeof defaultRoundGlobeMode | "simultaneous";

export const roundGlobeModeChoices: { id: RoundGlobeMode; label: string }[] = [
  { id: "sequential", label: "One at a time" },
  { id: "simultaneous", label: "All at once" },
];

export function isRoundGlobeMode(value: unknown): value is RoundGlobeMode {
  return value === "sequential" || value === "simultaneous";
}

export function configureRoundGlobe(state: RoomState, mode: RoundGlobeMode): RoomState {
  if (
    state.phase !== "lobby" ||
    !isRoundGlobeMode(mode) ||
    (state.roundGlobeMode ?? defaultRoundGlobeMode) === mode
  )
    return state;
  return { ...state, roundGlobeMode: mode, revision: state.revision + 1 };
}
