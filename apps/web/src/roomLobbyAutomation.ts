/** Lobby rules any player may trigger: hand off full public lobbies, auto-start handed-off matches. */
import { handOffLobby, lobbyPlayers, parsePublicRoom, shouldAutoLaunch } from "./publicLobby";
import type { MatchLaunch } from "./matchLaunch";
import { startRoom, type RoomState } from "./room";
import { randomizedCourseSeed } from "./roomCourseVariety";

/** After this long a handed-off match starts with whoever arrived, if the minimum is met. */
export const launchGraceMs = 15000;

/** Only show a timer when the grace-period fallback can actually start this handoff. */
export function lobbyStartDeadline(
  state: RoomState,
  launch: MatchLaunch | undefined,
  connectedAt: number,
): number | undefined {
  if (state.phase !== "lobby" || !launch || state.code !== launch.code) return undefined;
  if (parsePublicRoom(state.code)) return undefined;
  const here = lobbyPlayers(state);
  return here >= launch.min && here < launch.expected ? connectedAt + launchGraceMs : undefined;
}

/** Return the lobby state that should come next; unchanged when nothing applies. */
export function lobbyAutomation(
  state: RoomState,
  launch: MatchLaunch | undefined,
  waitedMs: number,
  makeCode: () => string,
  seed: number,
  sample?: () => number,
): RoomState {
  if (state.phase !== "lobby") return state;
  if (shouldAutoLaunch(state)) return handOffLobby(state, makeCode());
  if (!launch || parsePublicRoom(state.code)) return state;
  const here = lobbyPlayers(state);
  const everyone = here >= launch.expected;
  return everyone || (waitedMs >= launchGraceMs && here >= launch.min)
    ? startRoom(state, randomizedCourseSeed(state, seed, sample))
    : state;
}
