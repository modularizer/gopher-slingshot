/** Standard lobby modes are encoded by the launch-origin segment of an invite. */
import {
  currentWorldTargets,
  defaultGame,
  defaultRounds,
  gameOf,
  parseGame,
  settingsFor,
  type Game,
} from "./games";
import { mobileCameraDevice, usesDeviceOrigin } from "./lobbyDevicePolicy";
import { configureRoom, type RoomState } from "./room";

export type LobbyPlayMode = "from-here" | "city-to-city";

export const lobbyPlayModes = [
  { id: "from-here", label: "From here" },
  { id: "city-to-city", label: "City to city" },
] as const satisfies readonly { id: LobbyPlayMode; label: string }[];

export function lobbyPlayMode(game: Game): LobbyPlayMode {
  return usesDeviceOrigin(game.origins) ? "from-here" : "city-to-city";
}

export function defaultLobbyGame(userAgent: string, touchPoints: number): Game {
  return {
    targets: currentWorldTargets,
    origins: mobileCameraDevice(userAgent, touchPoints) ? "me" : "cities",
  };
}

export function newLobbyGame(): Game {
  return defaultLobbyGame(navigator.userAgent, navigator.maxTouchPoints);
}

export function gameWithPlayMode(game: Game, mode: LobbyPlayMode): Game {
  if (lobbyPlayMode(game) === mode) return game;
  const origins = mode === "from-here" ? "me" : "cities";
  const targets = parseGame(origins, game.targets)?.targets ?? defaultGame.targets;
  return { ...game, origins, targets };
}

export function chooseLobbyPlayMode(state: RoomState, mode: LobbyPlayMode): RoomState {
  const current = gameOf(state);
  const game = gameWithPlayMode(current, mode);
  if (game === current) return state;
  const next = settingsFor(game, state.originId);
  const updated = configureRoom(
    state,
    next.modeId,
    next.originId,
    next.rounds ?? defaultRounds,
    state.blind,
    state.toleranceDegrees,
    next.allowPlayerOrigins,
  );
  // Personal origins cannot represent the fixed daily challenge on a shared leaderboard.
  return updated === state ? state : { ...updated, dailyCourse: undefined };
}
