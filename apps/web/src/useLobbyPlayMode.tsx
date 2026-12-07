/** Resolve device defaults before joining; accepted room state always outranks a device default. */
import { useState } from "react";
import { gameOf, type Game } from "./games";
import { LobbyPlayModePicker } from "./LobbyPlayModePicker";
import { usesDeviceOrigin } from "./lobbyDevicePolicy";
import {
  chooseLobbyPlayMode,
  gameWithPlayMode,
  lobbyPlayMode,
  newLobbyGame,
  type LobbyPlayMode,
} from "./lobbyPlayMode";
import { parsePublicRoom } from "./publicLobby";
import type { RoomPlayer, RoomState } from "./room";

export function useLobbyPlayMode({
  game,
  state,
  id,
  fresh,
  publish,
}: {
  game: Game | undefined;
  state: RoomState | null;
  id: string;
  fresh: boolean;
  publish: (state: RoomState) => void;
}) {
  const [created, setCreated] = useState<Game>(() => game ?? newLobbyGame());
  const starting = !state || (state.revision === 0 && state.hostId === id);
  const active = starting ? created : gameOf(state);

  function setupPicker(me: RoomPlayer | undefined): React.ReactNode {
    function change(mode: LobbyPlayMode): void {
      if (state && me) publish(chooseLobbyPlayMode(state, mode));
      else if (fresh) setCreated((prior) => gameWithPlayMode(prior, mode));
    }
    if (state ? !me || parsePublicRoom(state.code) : !fresh) return null;
    return <LobbyPlayModePicker mode={lobbyPlayMode(active)} onChange={change} />;
  }

  return {
    created,
    explicit: Boolean(game) || fresh,
    phone: usesDeviceOrigin(active.origins),
    setupPicker,
  };
}

export function phoneModeAction(enabled: boolean, action: () => void): (() => void) | undefined {
  return enabled ? action : undefined;
}
