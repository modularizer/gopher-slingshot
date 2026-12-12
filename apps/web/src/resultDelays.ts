/** Room-selected holds after the round globe and the podium animations settle. */
import { sharedCourtEnabled } from "./roomAppeals";
import type { RoomState } from "./room";
import type { RoundGlobeMode } from "./roundGlobeMode";

const globeDelays = [1, 3, 5, 10, 15, 30] as const;
const podiumDelays = [2, 5, 10, 15, 30, 60] as const;

export interface ResultDelays {
  globeSeconds: (typeof globeDelays)[number];
  podiumSeconds: "auto" | (typeof podiumDelays)[number];
}

export interface RoomResultSettings {
  roundGlobeMode?: RoundGlobeMode;
  resultDelays?: ResultDelays;
}

export const defaultResultDelays: Readonly<ResultDelays> = {
  globeSeconds: 3,
  podiumSeconds: "auto",
};

const toChoice = <T extends number>(id: T) => ({
  id,
  label: `${id.toString()} sec`,
});
export const globeDelayChoices = globeDelays.map(toChoice);
export const podiumDelayChoices = [
  { id: "auto" as const, label: "Auto" },
  ...podiumDelays.map(toChoice),
];

/** Give shared-room standings more time, without changing solo or explicit holds. */
export function podiumHoldSeconds(state: RoomState): number {
  const setting = resultDelaysFor(state).podiumSeconds;
  if (setting !== "auto") return setting;
  const players = state.players.filter(({ spectator }) => !spectator).length;
  if (players <= 1) return 10;
  if (sharedCourtEnabled(state)) return players === 2 ? 18 : 22;
  return players === 2 ? 12 : 15;
}

export function validResultDelays(value: unknown): value is ResultDelays {
  if (typeof value !== "object" || value === null) return false;
  if (!("globeSeconds" in value) || !("podiumSeconds" in value)) return false;
  const { globeSeconds, podiumSeconds } = value;
  return (
    globeDelays.some((seconds) => globeSeconds === seconds) &&
    (podiumSeconds === "auto" || podiumDelays.some((seconds) => podiumSeconds === seconds))
  );
}

export function configureResultDelays(state: RoomState, resultDelays: ResultDelays): RoomState {
  if (state.phase !== "lobby" || !validResultDelays(resultDelays)) return state;
  return { ...state, resultDelays, revision: state.revision + 1 };
}

export function resultDelaysFor(state: RoomResultSettings): Readonly<ResultDelays> {
  return state.resultDelays ?? defaultResultDelays;
}
