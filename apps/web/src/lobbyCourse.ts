/** Course presets update the existing room, including the shared seed for a UTC daily challenge. */
import { dailyChallenge, validDailyNumber, validDate } from "./dailyChallenge";
import { gameOf, settingsFor, type Game } from "./games";
import { allowedRoomOrigin } from "./launchOrigins";
import { findMode } from "./locations";
import { isRecord } from "./peerValidation";
import { configureRoom, type RoomState } from "./room";

export interface DailyCourseKey {
  date: string;
  number: number;
}

export function isDailyCourseKey(value: unknown): value is DailyCourseKey {
  return (
    isRecord(value) &&
    typeof value.date === "string" &&
    validDate(value.date) &&
    typeof value.number === "number" &&
    validDailyNumber(value.number)
  );
}

const dailyOrigin = "photo-times-square";

export function dailySeed(daily: DailyCourseKey | undefined): number | undefined {
  return daily === undefined ? undefined : dailyChallenge(daily.date, daily.number).seed;
}

export function applyDailyMarker(state: RoomState, key: DailyCourseKey | undefined): RoomState {
  if (!key) return { ...state, dailyCourse: undefined };
  const { game } = dailyChallenge(key.date, key.number);
  const expected = settingsFor(game, dailyOrigin);
  const valid =
    state.modeId === expected.modeId &&
    state.originId === expected.originId &&
    state.rounds === expected.rounds &&
    !state.allowPlayerOrigins;
  return { ...state, dailyCourse: valid ? key : undefined };
}

/** Swap target collections without changing the countdown, compass or other room preferences. */
export function chooseLobbyCourse(
  state: RoomState,
  targets: string,
  daily?: DailyCourseKey,
): RoomState {
  const current = gameOf(state);
  const game: Game = daily
    ? dailyChallenge(daily.date, daily.number).game
    : {
        ...current,
        origins: current.origins === "each" ? "me" : current.origins,
        targets,
      };
  const settings = settingsFor(game, daily ? dailyOrigin : state.originId);
  const mode = findMode(settings.modeId);
  if (!mode) return state;
  const origin =
    !daily && allowedRoomOrigin(state.originId, mode.ids) ? state.originId : settings.originId;
  const updated = configureRoom(
    state,
    settings.modeId,
    origin,
    settings.rounds ?? state.rounds,
    state.blind,
    state.toleranceDegrees,
    settings.allowPlayerOrigins,
  );
  return updated === state ? state : applyDailyMarker(updated, daily);
}
