/** Remember the last costume actually used, rather than one only previewed in the lobby. */
import { useEffect } from "react";
import { recordPlayedCostume } from "./gopher/costumeHistory";
import type { RoomState } from "./room";
import type { RoomView } from "./roomView";

export function usePlayedRoomCostume(
  phase: RoomState["phase"] | undefined,
  view: RoomView | null,
): void {
  const costume = view?.me?.costumeId;
  useEffect(() => {
    if (phase === "aim" && costume) recordPlayedCostume(costume);
  }, [phase, costume]);
}
