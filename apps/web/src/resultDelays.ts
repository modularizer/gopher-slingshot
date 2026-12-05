/** Room-selected holds after the round globe and the podium animations settle. */
import type { RoomState } from "./room";
import type { RoundGlobeMode } from "./roundGlobeMode";

const globeDelays = [1, 3, 5, 10, 15, 30] as const;
const podiumDelays = [2, 5, 10, 15, 30, 60] as const;

export interface ResultDelays {
  globeSeconds: (typeof globeDelays)[number];
  podiumSeconds: (typeof podiumDelays)[number];
}

export interface RoomResultSettings {
  roundGlobeMode?: RoundGlobeMode;
  resultDelays?: ResultDelays;
}

export const defaultResultDelays: Readonly<ResultDelays> = {
  globeSeconds: 10,
  podiumSeconds: 15,
};

const toChoice = <T extends number>(id: T) => ({
  id,
  label: `${id.toString()} sec`,
});
export const globeDelayChoices = globeDelays.map(toChoice);
export const podiumDelayChoices = podiumDelays.map(toChoice);

export function validResultDelays(value: unknown): value is ResultDelays {
  if (typeof value !== "object" || value === null) return false;
  if (!("globeSeconds" in value) || !("podiumSeconds" in value)) return false;
  const { globeSeconds, podiumSeconds } = value;
  return (
    globeDelays.some((seconds) => globeSeconds === seconds) &&
    podiumDelays.some((seconds) => podiumSeconds === seconds)
  );
}

export function configureResultDelays(state: RoomState, resultDelays: ResultDelays): RoomState {
  if (state.phase !== "lobby" || !validResultDelays(resultDelays)) return state;
  return { ...state, resultDelays, revision: state.revision + 1 };
}

export function resultDelaysFor(state: RoomResultSettings): Readonly<ResultDelays> {
  return state.resultDelays ?? defaultResultDelays;
}
