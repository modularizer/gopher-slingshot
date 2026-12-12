/** Apply random gags only in the real offline solo route, not a multiplayer room with one shooter. */
import { useContext } from "react";
import type { RoomState } from "./room";
import { DailyContext } from "./dailyContext";
import { SoloContext } from "./soloContext";
import { roundPrank } from "./roundPrank";

export function useRoundPrank(state: RoomState, target: string | undefined, round = state.round) {
  const solo = useContext(SoloContext);
  const daily = useContext(DailyContext);
  const safe = solo || state.gagConsent ? state : { ...state, sabotage: [] };
  return roundPrank(safe, target, round, solo, daily);
}
