/** Bind one room connection to the current route and release it on navigation. */
import { useContext, useEffect, type RefObject } from "react";
import { LobbyMigration } from "./LobbyMigration";
import type { RoomPackBus } from "./creatorPacks/roomPackBus";
import type { createRoomShotArchive } from "./matchHistory";
import type { MatchLaunch } from "./matchLaunch";
import type { RoomState } from "./room";
import { RoomConnection } from "./roomConnection";
import { multiplayerNameRequired } from "./roomDisplayName";
import { wireRoomName } from "./roomName";
import { parsePublicRoom } from "./publicLobby";

interface ConnectionInputs {
  code: string;
  id: string;
  fresh: boolean;
  solo: boolean | undefined;
  watchOnly: boolean;
  launch: MatchLaunch | undefined;
  attempt: number;
  connectionRef: RefObject<RoomConnection | null>;
  nameRef: RefObject<string>;
  personalOriginRef: RefObject<string | undefined>;
  mayJoin: RefObject<(known: RoomState | undefined) => boolean>;
  tutorial: RefObject<boolean>;
  initialRoom: RefObject<(room: RoomState) => RoomState>;
  archive: ReturnType<typeof createRoomShotArchive>;
  capture: (state: RoomState) => void;
  packBus: RoomPackBus;
  setState: (state: RoomState) => void;
  setConnection: (message: string) => void;
  setCanRetry: (retry: boolean) => void;
}

export function useRoomConnectionLifecycle({
  code,
  id,
  fresh,
  solo,
  watchOnly,
  launch,
  attempt,
  connectionRef,
  nameRef,
  personalOriginRef,
  mayJoin,
  tutorial,
  initialRoom,
  archive,
  capture,
  packBus,
  setState,
  setConnection,
  setCanRetry,
}: ConnectionInputs): void {
  const migration = useContext(LobbyMigration);
  useEffect(() => {
    const room = new RoomConnection({
      code,
      watchOnly,
      joinExisting: !fresh && !launch && !parsePublicRoom(code),
      solo,
      launch,
      id,
      name: wireRoomName(nameRef.current),
      packBus,
      mayJoin: (known) => !multiplayerNameRequired(solo, nameRef.current) && mayJoin.current(known),
      tutorialOpen: () => tutorial.current,
      initialRoom: (room) => initialRoom.current(room),
      onState(next) {
        archive.record(next, personalOriginRef.current);
        capture(next);
        setState(next);
      },
      onStatus(message, retry = false) {
        setConnection(message);
        setCanRetry(retry);
      },
    });
    connectionRef.current = room;
    const unregister = migration?.register(room);
    const pagehide = (event: PageTransitionEvent): void => {
      if (!event.persisted) room.pageHidden();
    };
    window.addEventListener("pagehide", pagehide);
    return () => {
      window.removeEventListener("pagehide", pagehide);
      if (unregister) unregister();
      else room.close();
      connectionRef.current = null;
    };
  }, [
    archive,
    attempt,
    capture,
    code,
    connectionRef,
    fresh,
    id,
    initialRoom,
    launch,
    mayJoin,
    migration,
    nameRef,
    packBus,
    personalOriginRef,
    setCanRetry,
    setConnection,
    setState,
    solo,
    tutorial,
    watchOnly,
  ]);
}
