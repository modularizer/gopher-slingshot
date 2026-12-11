/** The accepted playback ID scopes a device's "Start aiming" skip to that one reading. */
import type { RoomState } from "./room";
import { sharedAimStart, triviaPlaybackEnd } from "./roomTriviaReplay";
import { tabStorage } from "./tabStorage";

export const triviaSeenKey = "gopher-trivia-intro-seen";

export function triviaPlaybackToken(state: RoomState): string {
  return [
    state.code,
    state.matchSerial,
    state.matchSeed,
    state.round,
    state.triviaPlayback?.replay ?? 0,
  ].join(":");
}

export function readingBlocksLocalShot(state: RoomState, now: number): boolean {
  const opensAt = sharedAimStart(state);
  if (opensAt !== undefined) return now < opensAt;
  return (
    state.triviaPlayback != null &&
    now < triviaPlaybackEnd(state.triviaPlayback) &&
    tabStorage.getItem(triviaSeenKey) !== triviaPlaybackToken(state)
  );
}
