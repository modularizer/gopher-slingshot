/** Room-wide Trivia playback deadlines. Only a player still on the clue may request a replay. */
import { getTriviaQuestion } from "./places/triviaClues";
import { restorePlayerSeats } from "./roomCostumes";
import type { RoomState } from "./room";
import { triviaReplayGraceMs, triviaSpeechMs } from "./triviaReadingTime";

export interface RoundAimClock {
  peer: string;
  opensAt: number;
}

export const sharedAimLeadMs = 1200;

/** A recorded event opts in only if all admitted shooters support the same clock semantics. */
export function roundAimClock(
  state: RoomState,
  peer: string,
  eventTime: number,
  synced: boolean,
): RoundAimClock | undefined {
  if (!synced) return undefined;
  const shooters = restorePlayerSeats(state.players).filter((player) => !player.spectator);
  if (shooters.length < 2 || shooters.some((player) => !player.supportsSharedAim)) return undefined;
  return { peer, opensAt: eventTime + sharedAimLeadMs };
}

export function sharedAimStart(state: RoomState): number | undefined {
  if (!state.aimClock) return undefined;
  return state.triviaPlayback ? triviaPlaybackEnd(state.triviaPlayback) : state.aimClock.opensAt;
}

export interface TriviaPlayback {
  startsAt: number;
  durationMs: number;
  replay: number;
}

export function triviaPlaybackFor(state: RoomState, now: number, target?: string) {
  const question = target === undefined ? undefined : getTriviaQuestion(state.modeId, target);
  if (!question) return null;
  return { startsAt: now, durationMs: triviaSpeechMs(question), replay: 0 };
}

export function triviaPlaybackEnd(playback: TriviaPlayback): number {
  return playback.startsAt + playback.durationMs + triviaReplayGraceMs;
}

export function replayRoomTrivia(
  state: RoomState,
  playerId: string,
  round: number,
  replay: number,
  at: number,
): RoomState {
  const playback = state.triviaPlayback;
  if (state.phase !== "aim" || state.round !== round || playback?.replay !== replay) return state;
  if (state.firstShotAt != null || !state.players.some((p) => p.id === playerId && !p.spectator))
    return state;
  const end = triviaPlaybackEnd(playback);
  if (at < end - triviaReplayGraceMs || at >= end) return state;
  // Brief lead-in lets peers receive the replay before it starts.
  const startsAt = at + 250;
  const next = { ...playback, replay: replay + 1, startsAt };
  return {
    ...state,
    revision: state.revision + 1,
    triviaPlayback: next,
    turnEndsAt: state.turnSeconds ? triviaPlaybackEnd(next) + state.turnSeconds * 1000 : null,
  };
}

/** Reading and aiming use the same round-author clock; project both by the same offset. */
export function projectRoomAimClock(state: RoomState, offset: number): RoomState {
  if (!offset) return state;
  return {
    ...state,
    ...(state.turnEndsAt && { turnEndsAt: state.turnEndsAt + offset }),
    ...(state.aimClock && {
      aimClock: { ...state.aimClock, opensAt: state.aimClock.opensAt + offset },
    }),
    ...(state.aimClock && state.firstShotAt != null && { firstShotAt: state.firstShotAt + offset }),
    ...(state.triviaPlayback && {
      triviaPlayback: { ...state.triviaPlayback, startsAt: state.triviaPlayback.startsAt + offset },
    }),
  };
}
