/** Editable startup lobby while room lookup runs; room actions wait for a real connection. */
import { useMemo, useState } from "react";
import { createRoom } from "./room";
import { RoomLobby } from "./RoomLobby";
import { LobbyPermissionPrompt } from "./LobbyPermissionPrompt";
import type { useLobbyDevices } from "./useLobbyDevices";
import { wireRoomName } from "./roomName";

export function ConnectingLobby({
  code,
  id,
  name,
  onName,
  onCostume,
  devices,
}: {
  code: string;
  id: string;
  name: string;
  onName: (name: string) => void;
  onCostume: (id: string) => void;
  devices: ReturnType<typeof useLobbyDevices>;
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
        deviceSetup={<LobbyPermissionPrompt devices={devices} />}
        compactDeviceSetup={devices.requiredReady}
        onSettings={noop}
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
