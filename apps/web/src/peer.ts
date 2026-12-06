/** RTChat WebRTC adapter; room messages are validated by `roomEventWire`. */
import { tabStorage } from "./tabStorage";
import { decodeRoomMessage, encodeRoomMessage, type RoomMessage } from "./roomEventWire";
import { validRoomCode } from "./roomRouting";
import { roomTopic } from "./roomTopic";
import { buildSignaling, type SignalingConfig } from "./signalingConfig";
export type { RoomMessage } from "./roomEventWire";

interface Client {
  sendRTCChat(value: string): void;
  disconnect(): void;
  on(event: string, handler: (data: unknown, sender: unknown) => void): void;
}
interface Constructor {
  new (
    config: {
      name: string;
      topic: { room: string };
      assignToWindow: boolean;
      compression: { enabled: boolean };
    } & SignalingConfig,
  ): Client;
}
function validSdk(value: unknown): value is { MQTTRTCClient: Constructor } {
  return (
    value !== null &&
    typeof value === "object" &&
    "MQTTRTCClient" in value &&
    typeof value.MQTTRTCClient === "function"
  );
}
/** Length of generated random room codes. */
export const roomCodeLength = 4;
export function newCode(): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(roomCodeLength));
  return Array.from(bytes, (b) => letters[b % letters.length] ?? "A").join("");
}
export function localPeerId(): string {
  const key = "gopher-peer-id-v1";
  const saved = tabStorage.getItem(key);
  if (saved && /^[a-z0-9]{12}$/.test(saved)) return saved;
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const id = Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
  tabStorage.setItem(key, id);
  return id;
}
export function senderMatches(sender: string, id: string): boolean {
  return sender === "GS" + id || sender.startsWith("GS" + id + "(");
}
export class PeerRoom {
  private constructor(private readonly client: Client) {}
  send(message: RoomMessage): void {
    this.client.sendRTCChat(encodeRoomMessage(message));
  }
  close(): void {
    this.client.disconnect();
  }
  static async connect(
    code: string,
    id: string,
    onMessage: (message: RoomMessage, sender: string) => void,
    onConnection: (event: "online" | "peer" | "lost") => void,
  ): Promise<PeerRoom> {
    if (!validRoomCode(code)) throw new RangeError("Invalid room code");
    // Imported only when multiplayer is opened.
    // Absolute URL: Vite dev rewrites root-relative dynamic imports and rejects /public files.
    const url: string = new URL(
      import.meta.env.BASE_URL + "vendor/rtchat.esm.min.js",
      globalThis.location.href,
    ).href;
    const sdk: unknown = await import(/* @vite-ignore */ url);
    if (!validSdk(sdk)) throw new Error("RTChat bundle did not provide its expected client");
    const client = new sdk.MQTTRTCClient({
      name: "GS" + id,
      topic: { room: await roomTopic(code, globalThis.location.origin) },
      assignToWindow: false,
      // RTChat sends messages under 100 chars uncompressed but always lz-decompresses on receive,
      // dropping them as "Invalid payload" (this includes the handshake). Plain JSON both ways.
      compression: { enabled: false },
      ...buildSignaling,
    });
    client.on("mqttconnected", () => {
      onConnection("online");
    });
    client.on("connectedtopeer", () => {
      onConnection("peer");
    });
    client.on("disconnectedfrompeer", () => {
      onConnection("lost");
    });
    client.on("chat", (message, sender) => {
      const parsed = decodeRoomMessage(message);
      if (parsed && typeof sender === "string") onMessage(parsed, sender);
    });
    return new PeerRoom(client);
  }
}
