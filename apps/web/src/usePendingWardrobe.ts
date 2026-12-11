/** Carry a costume selection across initial room setup until membership is ready. */
import { useEffect, useRef } from "react";
import type { RoomConnection } from "./roomConnection";
import type { RoomState } from "./room";
import type { RoomView } from "./roomView";
export function usePendingWardrobe(
  state: RoomState | null,
  view: RoomView | null,
  connectionRef: React.RefObject<RoomConnection | null>,
) {
  const pendingCostume = useRef<string | undefined>(undefined);
  const joinedLobby = state?.phase === "lobby" && Boolean(view?.me);
  useEffect(() => {
    if (!joinedLobby || !pendingCostume.current || !connectionRef.current) return;
    const costumeId = pendingCostume.current;
    pendingCostume.current = undefined;
    connectionRef.current.send({ kind: "costume", costumeId });
  }, [joinedLobby, connectionRef]);
  return (costumeId: string): void => {
    pendingCostume.current = costumeId;
  };
}
