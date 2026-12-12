/** RTChat WebRTC adapter; room messages are validated by `roomEventWire`. */
import { tabStorage } from "./tabStorage";
import { decodeRoomMessage, encodeRoomMessage, type RoomMessage } from "./roomEventWire";
import { validRoomCode } from "./roomRouting";
import { roomTopic } from "./roomTopic";
import { buildSignaling, type SignalingConfig } from "./signalingConfig";
import { roomVoicePort } from "./voice/voicePort";
import { decodeVoice, encodeVoice, voicePeerId } from "./voice/voiceWire";
import { RatingExchange } from "./playerProgress/ratingExchange";
import { isPackFrame } from "./creatorPacks/roomWire";
import type { RoomPackBus } from "./creatorPacks/roomPackBus";
import { roomPackPort } from "./creatorPacks/roomPackPort";
import type { RoomState } from "./room";
export type { RoomMessage } from "./roomEventWire";

interface Client {
  sendRTCChat(value: string): void;
  sendOverRTC?(channel: string, value: string, peer: string): void;
  acceptCallFromUser?: (sender: string, media: unknown) => Promise<boolean>;
  readonly rtcConnections?: Record<
    string,
    { peerConnection: RTCPeerConnection; createdAt: number }
  >;
  readonly connectedUsers?: string[];
  isConnectedToUser?(peer: string): boolean;
  disconnect(): void;
  on(event: "connectionrequest", handler: (peer: unknown) => Promise<boolean>): void;
  on(event: string, handler: (data: unknown, sender: unknown) => void): void;
}
/** RTChat includes negotiating peers in connectedUsers. One unopened channel must not block the others. */
function broadcastChat(client: Client, message: string): void {
  if (!client.connectedUsers || !client.sendOverRTC) {
    client.sendRTCChat(message);
    return;
  }
  for (const peer of client.connectedUsers) sendToPeer(client, message, peer);
}

function sendToPeer(client: Client, message: string, peer: string): void {
  if (client.isConnectedToUser && !client.isConnectedToUser(peer)) return;
  try {
    client.sendOverRTC?.("chat", message, peer);
  } catch {
    // The channel can close during a send. The room digest repairs omitted events.
  }
}
export type DiscoverySignal = "online" | "connecting" | "peer" | "lost";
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
  private constructor(
    private readonly client: Client,
    private readonly detachVoice: () => void,
    private readonly ratings: RatingExchange,
    private readonly packs: ReturnType<typeof roomPackPort>,
  ) {}
  /** Leave a live ICE check intact; restarting MQTT destroys the peer connection too. */
  hasActiveIceCheck(now: number): boolean {
    const maxNegotiationMs = 45_000;
    return Object.values(this.client.rtcConnections ?? {}).some(
      ({ peerConnection, createdAt }) =>
        (peerConnection.iceConnectionState === "checking" ||
          peerConnection.connectionState === "connecting") &&
        now - createdAt < maxNegotiationMs,
    );
  }
  send(message: RoomMessage): void {
    broadcastChat(this.client, encodeRoomMessage(message));
  }
  close(): void {
    this.ratings.close();
    this.packs.close();
    this.detachVoice();
    this.client.disconnect();
  }
  static async connect(
    code: string,
    id: string,
    onMessage: (message: RoomMessage, sender: string) => void,
    onConnection: (event: DiscoverySignal, peer?: string) => void,
    room?: () => RoomState | undefined,
    packBus?: RoomPackBus,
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
    // The vendor's generic call UI is not used by Gopher; it must never obtain
    // media on an incoming invitation. Room voice negotiates its own audio-only tracks.
    client.acceptCallFromUser = () => Promise.resolve(false);
    const voice = roomVoicePort(code, id);
    const detachVoice = voice.bind((peer, signal) => {
      sendToPeer(client, encodeVoice(signal), "GS" + peer);
    });
    const ratings = new RatingExchange(id, room ?? (() => undefined), {
      request: (message) => {
        broadcastChat(client, message);
      },
      reply: (message, sender) => {
        sendToPeer(client, message, sender);
      },
    });
    const packs = roomPackPort(
      id,
      room ?? (() => undefined),
      (message, peer) => {
        sendToPeer(client, message, peer);
      },
      packBus,
    );
    client.on("mqttconnected", () => {
      onConnection("online");
    });
    client.on("connectionrequest", (peer) => {
      if (typeof peer === "string" && peer.startsWith("GS") && !client.isConnectedToUser?.(peer))
        onConnection("connecting", peer);
      return Promise.resolve(true);
    });
    client.on("connectedtopeer", (peer) => {
      onConnection("peer", typeof peer === "string" ? peer : undefined);
      ratings.request();
      packs.start();
    });
    client.on("disconnectedfrompeer", (peer) => {
      onConnection("lost", typeof peer === "string" ? peer : undefined);
    });
    client.on("chat", (message, sender) => {
      if (typeof sender !== "string") return;
      if (isPackFrame(message)) {
        packs.receive(message, sender);
        return;
      }
      const peer = voicePeerId(sender);
      const signal = decodeVoice(message);
      if (peer && signal) {
        voice.receive(peer, signal);
        return;
      }
      if (ratings.receive(message, sender)) return;
      const parsed = decodeRoomMessage(message);
      if (parsed) onMessage(parsed, sender);
    });
    return new PeerRoom(client, detachVoice, ratings, packs);
  }
}
