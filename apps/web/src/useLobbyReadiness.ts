/** Publish only changes from the room's current readiness, scoped to the active connection. */
import { useEffect, useRef } from "react";
import { useGuideIsOpen } from "./onboarding/GuideEntry";
import { lobbyReadyUpdate } from "./lobbyReadiness";
import type { RoomState } from "./room";
import type { RoomConnection } from "./roomConnection";
import type { RoomView } from "./roomView";

export function useLobbyReadiness(
  state: RoomState | null,
  view: RoomView | null,
  personalOrigin: string | undefined,
  setupPending: boolean,
  connection: React.RefObject<RoomConnection | null>,
  attempt: number,
): void {
  const tutorial = useGuideIsOpen();
  const ready = lobbyReadyUpdate(state, view?.me, personalOrigin, setupPending, tutorial);
  const sent = useRef<{ room: RoomConnection; ready: boolean; tutorial: boolean } | undefined>(
    undefined,
  );
  useEffect(() => {
    const room = connection.current;
    if (ready === undefined || !room) {
      sent.current = undefined;
      return;
    }
    if (
      sent.current?.room === room &&
      sent.current.ready === ready &&
      sent.current.tutorial === tutorial
    )
      return;
    sent.current = { room, ready, tutorial };
    room.send({ kind: "ready", ready, tutorial });
  }, [ready, tutorial, connection, attempt]);
}
