/** Separate RTChat channel for a single display and an invited phone. */
import {
  controllerKeys,
  controllerName,
  signControllerMessage,
  verifyControllerMessage,
  type ControllerEnvelope,
  type ControllerMessage,
  type ControllerRole,
} from "./phoneControllerWire";
import { buildSignaling, type SignalingConfig } from "./signalingConfig";

interface RTCClient {
  on(event: string, receive: (data: unknown, sender: unknown) => void): void;
  sendRTCChat(data: string): void;
  disconnect(): void;
}
interface RTCSdk {
  MQTTRTCClient: new (
    options: {
      name: string;
      topic: { room: string };
      assignToWindow: false;
      compression: { enabled: false };
    } & SignalingConfig,
  ) => RTCClient;
}
function validSdk(sdk: unknown): sdk is RTCSdk {
  return Boolean(
    sdk &&
    typeof sdk === "object" &&
    "MQTTRTCClient" in sdk &&
    typeof sdk.MQTTRTCClient === "function",
  );
}

interface Options {
  token: string;
  role: ControllerRole;
  id: string;
  receive: (envelope: ControllerEnvelope) => void;
  connected: () => void;
  disconnected: () => void;
}
export interface PhoneControllerPeer {
  send(message: ControllerMessage): void;
  close(): void;
}

export async function connectPhoneController({
  token,
  role,
  id,
  receive,
  connected,
  disconnected,
}: Options): Promise<PhoneControllerPeer> {
  // Absolute URL: Vite dev rewrites root-relative dynamic imports and rejects /public files.
  const vendor: string = new URL(
    import.meta.env.BASE_URL + "vendor/rtchat.esm.min.js",
    globalThis.location.href,
  ).href;
  const [{ topic, key }, sdk] = await Promise.all([
    controllerKeys(token),
    import(/* @vite-ignore */ vendor) as Promise<unknown>,
  ]);
  if (!validSdk(sdk)) throw new Error("Controller transport unavailable");
  const client = new sdk.MQTTRTCClient({
    name: controllerName(role, id),
    topic: { room: topic },
    assignToWindow: false,
    // RTChat drops uncompressed sub-100-char messages when compression is on; send plain JSON.
    compression: { enabled: false },
    ...buildSignaling,
  });
  const remote = role === "screen" ? "phone" : "screen";
  const lastSeen = new Map<string, number>();
  let counter = 0;
  let closed = false;
  let outgoing = Promise.resolve();
  let incoming = Promise.resolve();
  client.on("connectedtopeer", connected);
  client.on("disconnectedfrompeer", disconnected);
  client.on("chat", (data, sender) => {
    incoming = incoming
      .then(async () => {
        const envelope = await verifyControllerMessage(key, remote, data, sender);
        if (!envelope || closed || envelope.n <= (lastSeen.get(envelope.id) ?? 0)) return;
        if (!lastSeen.has(envelope.id) && lastSeen.size >= 8) return;
        lastSeen.set(envelope.id, envelope.n);
        receive(envelope);
      })
      .catch(() => undefined);
  });
  return {
    send(message) {
      const n = ++counter;
      outgoing = outgoing
        .then(async () => {
          const value = await signControllerMessage(key, role, id, n, message);
          if (!closed) client.sendRTCChat(value);
        })
        .catch(() => undefined);
    },
    close() {
      closed = true;
      client.disconnect();
    },
  };
}
