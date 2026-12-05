/** Inert lobby drawn from a local placeholder room while the real room is still being found. */
import { useMemo } from "react";
import { createRoom } from "./room";
import { RoomLobby } from "./RoomLobby";
import { wireRoomName } from "./roomName";

export function ConnectingLobby({
  code,
  id,
  name,
  onName,
}: {
  code: string;
  id: string;
  name: string;
  onName: (name: string) => void;
}): React.JSX.Element {
  const state = useMemo(() => createRoom(code, id, wireRoomName(name)), [code, id, name]);
  const noop = (): void => undefined;
  return (
    <fieldset className="room-connecting" disabled aria-busy="true">
      <RoomLobby
        state={state}
        name={name}
        onName={onName}
        me={state.players[0]}
        onSettings={noop}
        onReady={noop}
        onObserve={noop}
        onCostume={noop}
        onPreviewCostume={noop}
        onStart={noop}
      />
    </fieldset>
  );
}
