/** Editable startup lobby while room lookup runs; room actions wait for a real connection. */
import { useMemo, useState } from "react";
import { createRoom } from "./room";
import { RoomLobby } from "./RoomLobby";
import { wireRoomName } from "./roomName";

export function ConnectingLobby({
  code,
  id,
  name,
  onName,
  onCostume,
}: {
  code: string;
  id: string;
  name: string;
  onName: (name: string) => void;
  onCostume: (id: string) => void;
}): React.JSX.Element {
  const state = useMemo(() => createRoom(code, id, wireRoomName(name)), [code, id, name]);
  const [costumeId, select] = useState<string>();
  const own = state.players[0];
  const me = own && costumeId ? { ...own, costumeId } : own;
  const noop = (): void => undefined;
  return (
    <div className="room-connecting">
      <RoomLobby
        state={state}
        name={name}
        onName={onName}
        me={me}
        connecting
        onSettings={noop}
        onReady={noop}
        onObserve={noop}
        onCostume={(id) => {
          select(id);
          onCostume(id);
        }}
        onPreviewCostume={noop}
        onStart={noop}
      />
    </div>
  );
}
