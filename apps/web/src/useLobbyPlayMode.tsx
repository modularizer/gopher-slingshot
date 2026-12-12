/** Resolve device defaults before joining; accepted room state always outranks a device default. */
import { useState } from "react";
import { gameOf, type Game } from "./games";
import { LobbyPlayModePicker } from "./LobbyPlayModePicker";
import {
  defaultAimControls,
  readAimControls,
  saveAimControls,
  type AimControls,
} from "./lobbyAimControls";
import { motionAccess } from "./controls";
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
  legacySeed,
  publish,
}: {
  game: Game | undefined;
  state: RoomState | null;
  id: string;
  fresh: boolean;
  legacySeed?: boolean;
  publish: (state: RoomState) => void;
}) {
  const [created, setCreated] = useState<Game>(() => {
    if (game) return game;
    const defaults = newLobbyGame();
    return legacySeed ? { ...defaults, targets: "world" } : defaults;
  });
  const starting = !state || (state.revision === 0 && state.hostId === id);
  const active = starting ? created : gameOf(state);

  const [selection, setSelection] = useState(readAimControls);
  const fallback = defaultAimControls(
    navigator.userAgent,
    navigator.maxTouchPoints,
    motionAccess() === "ready",
  );
  const available = fallback === "motion";
  const aim = available ? (selection ?? fallback) : "drag";

  function setAim(aim: AimControls): void {
    setSelection(aim);
    saveAimControls(aim);
  }
  const personal = usesDeviceOrigin(active.origins);

  function picker(me: RoomPlayer | undefined, aimOnly = false): React.ReactNode {
    function change(mode: LobbyPlayMode): void {
      if (state && me) publish(chooseLobbyPlayMode(state, mode));
      else if (fresh) setCreated((prior) => gameWithPlayMode(prior, mode));
    }
    const canChooseOrigin = state ? Boolean(me && !parsePublicRoom(state.code)) : fresh;
    return (
      <LobbyPlayModePicker
        mode={lobbyPlayMode(active)}
        aim={aim}
        {...(canChooseOrigin && !aimOnly && { onChange: change })}
        aimOnly={aimOnly}
        onAim={setAim}
        motionAvailable={available}
      />
    );
  }

  return {
    setup: { game: created, explicit: Boolean(game) || fresh, usesMotion: aim === "motion" },
    phone: aim === "motion",
    personal,
    toggleOn: (request: (power: number, choose: () => void) => void, power: number) => {
      if (!available) return undefined;
      return () => {
        request(power, () => {
          setAim("motion");
        });
      };
    },
    picker,
    lobbyOptions: (me: RoomPlayer | undefined) => ({ inline: picker(me), extra: picker(me, true) }),
    withDrag: (turnOff: () => void) => () => {
      setAim("drag");
      turnOff();
    },
  };
}
