/** Adapt the shared bounded WebRTC mesh to room event/log messages. */
import { decodeRoomMessage, encodeRoomMessage, type RoomMessage } from "./roomEventWire";
import { roomTopic } from "./roomTopic";
import { ScoreMeshTransport, type MeshConnectionEvent } from "./scoreMeshTransport";

export class ScoreMeshRoom {
  private constructor(private readonly link: ScoreMeshTransport) {}

  static async connect(
    code: string,
    id: string,
    onMessage: (message: RoomMessage, sender: string) => void,
    connection: MeshConnectionEvent,
  ): Promise<ScoreMeshRoom> {
    const room = await roomTopic(code, location.origin);
    const link = await ScoreMeshTransport.connect(
      "mrtchat/" + room + "/mesh1",
      id,
      (value, sender) => {
        const message = decodeRoomMessage(value);
        if (message) onMessage(message, "GS" + sender);
      },
      connection,
    );
    return new ScoreMeshRoom(link);
  }

  send(message: RoomMessage, except?: string): void {
    this.link.send(encodeRoomMessage(message), except?.slice(2));
  }

  sendTo(message: RoomMessage, sender: string): void {
    this.link.sendTo(encodeRoomMessage(message), sender.slice(2));
  }

  close(): void {
    this.link.close();
  }
}
