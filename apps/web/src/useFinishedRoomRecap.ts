/** Keep a completed recap until dismissed, without reopening it on peer-state updates. */
import { useCallback, useRef, useState } from "react";
import type { createRoomShotArchive } from "./matchHistory";
import type { FinishedMatch } from "./MatchResults";
import type { RoomState } from "./room";
import { completedMatchKey, shouldShowRecap, waitingInFinishedLobby } from "./finishedRoomLobby";

export function useFinishedRoomRecap(
  archive: ReturnType<typeof createRoomShotArchive>,
  live: RoomState | null,
) {
  const [finished, setFinished] = useState<FinishedMatch | null>(null);
  const dismissed = useRef<number | null>(null);
  const capture = useCallback(
    (state: RoomState): void => {
      if (!shouldShowRecap(state, dismissed.current)) return;
      setFinished((prior) => {
        if (
          prior &&
          (prior.state.matchId !== state.matchId ||
            (prior.state.scoreAppealCount ?? 0) === (state.scoreAppealCount ?? 0))
        )
          return prior;
        return { state, shots: archive.shots(), allShots: archive.all() };
      });
    },
    [archive],
  );
  return {
    finished,
    capture,
    dismiss() {
      if (finished) dismissed.current = completedMatchKey(finished.state);
      setFinished(null);
    },
    waitingForHost: waitingInFinishedLobby(live, dismissed.current),
  };
}
