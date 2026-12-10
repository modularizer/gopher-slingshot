/** Room-wide Trivia playback deadlines. Only a player still on the clue may request a replay. */
import { getTriviaQuestion } from "./places/triviaClues";
import type { RoomState } from "./room";
import { triviaReplayGraceMs, triviaSpeechMs } from "./triviaReadingTime";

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
    ...(state.triviaPlayback && {
      triviaPlayback: { ...state.triviaPlayback, startsAt: state.triviaPlayback.startsAt + offset },
    }),
  };
}
