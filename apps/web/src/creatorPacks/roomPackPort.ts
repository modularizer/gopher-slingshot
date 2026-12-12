/** Keep pack file parsers and storage out of room startup. */
import type { RoomState } from "../room";
import type { RoomPackBus } from "./roomPackBus";
import type { RoomPackSync } from "./roomSync";

export function roomPackPort(
  id: string,
  room: () => RoomState | undefined,
  send: (wire: string, peer: string) => void,
  bus?: RoomPackBus,
) {
  let sync: RoomPackSync | undefined;
  let loading: Promise<void> | undefined;
  let closed = false;
  return {
    start(): void {
      if (!bus || closed || sync || loading || import.meta.env.VITE_ROOM_PACK_SYNC === "0") return;
      loading = import("./roomSync")
        .then(({ RoomPackSync }) => {
          if (!closed) sync = new RoomPackSync(id, room, send, bus);
        })
        .catch(() => undefined)
        .finally(() => {
          loading = undefined;
        });
    },
    receive(raw: string, sender: string): void {
      sync?.receive(raw, sender);
    },
    close(): void {
      closed = true;
      sync?.close();
      sync = undefined;
    },
  };
}
