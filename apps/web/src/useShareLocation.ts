/**
 * In an everyone's-locations game each player tells the room where they are, so a round can be
 * played from their place. The position is shared only while such a game is set up, rounded
 * coarsely, and only after the player has a location (detected or chosen).
 */
import {
  publicLaunchOrigin,
  maskedPublicRoom,
  usePublicLaunchPrivacy,
} from "./publicLaunchPrivacy";
import { resolveCoordinateOrigin } from "./launchOrigins";
import { useEffect, useRef } from "react";
import { eachDestination } from "./locations";
import { sharedLocationId } from "./roomEach";
import type { RoomState } from "./room";
import type { RoomEventBody } from "./roomLog";

export function useShareLocation(
  state: RoomState | null,
  playerId: string,
  personalOrigin: string | undefined,
  send: (body: RoomEventBody) => void,
): void {
  const sender = useRef(send);
  sender.current = send;
  const each = state ? eachDestination(state.modeId) !== undefined : false;
  const lobby = state?.phase === "lobby";
  const mine = state?.players.find((player) => player.id === playerId);
  const shared = mine?.locationId;
  const protect = Boolean(state && maskedPublicRoom(state.code));
  const mode = usePublicLaunchPrivacy();
  const spectating = mine?.spectator ?? true;
  useEffect(() => {
    if (!each || !lobby || spectating || !personalOrigin) return;
    const next =
      protect && resolveCoordinateOrigin(personalOrigin)
        ? publicLaunchOrigin(personalOrigin, mode)?.id
        : sharedLocationId(personalOrigin);
    if (next && next !== shared) sender.current({ kind: "location", originId: next });
  }, [each, lobby, spectating, personalOrigin, shared, protect, mode]);
}
