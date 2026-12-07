/** Transport for sealed owner requests over RTChat DMs; broker signaling carries no reports. */
import { combinedAbort } from "../combinedAbort";
import { buildSignaling, type SignalingConfig } from "../signalingConfig";
import { roomTopic } from "../roomTopic";
import { ownerKey, sealForOwner, type EnvelopeKind } from "./ownerEnvelope";

interface RtcClient {
  sendRTCDM(data: string, target: string): void;
  disconnect(): void;
  load(): Promise<void>;
  on(event: "connectionrequest", handler: (data: unknown) => Promise<boolean>): void;
  on(event: string, handler: (data: unknown, sender: unknown) => void): void;
}
type RtcOptions = {
  name: string;
  topic: { room: string };
  assignToWindow: false;
  compression: { enabled: false };
  load: false;
  tabs: { enabled: false };
  storage: { getItem: () => null; setItem: () => void };
} & SignalingConfig;
const roster = /^gopher-(?:owner|tester)-[A-Za-z0-9_-]{12,24}(?:\([^\r\n]{1,32}\))?$/;
const fragmentSize = 12_000;
const maxFragments = 260;
const timeout = 12_000;
type Role = "owner" | "tester";
type Pending = (data: Record<string, unknown>) => void;
type Peer = { send: (data: object, target: string) => void; close: () => void };
type Handler = (data: unknown, from: string) => void;

function object(data: unknown): data is Record<string, unknown> {
  return data !== null && typeof data === "object" && !Array.isArray(data);
}

async function rtcClient(options: RtcOptions): Promise<RtcClient> {
  const url = new URL(import.meta.env.BASE_URL + "vendor/rtchat.esm.min.js", location.href).href;
  const module: unknown = await import(/* @vite-ignore */ url);
  if (!object(module) || typeof module.MQTTRTCClient !== "function")
    throw new Error("RTChat unavailable");
  const Client = module.MQTTRTCClient as new (config: RtcOptions) => RtcClient;
  return new Client(options);
}

export async function connectOwnerPeer(
  role: Role,
  keyId: string,
  message: Handler,
  peer: (remote: string, connected: boolean) => void,
  online?: () => void,
): Promise<Peer> {
  const deployment = new URL(import.meta.env.BASE_URL, location.origin).href;
  const room = await roomTopic("PRIVATE-COLLECTOR-1-" + keyId, deployment);
  const id =
    role === "owner" ? keyId.slice(0, 18) : crypto.randomUUID().replaceAll("-", "").slice(0, 18);
  const client = await rtcClient({
    name: `gopher-${role}-${id}`,
    topic: { room },
    assignToWindow: false,
    compression: { enabled: false },
    load: false,
    tabs: { enabled: false },
    storage: { getItem: () => null, setItem: () => undefined },
    ...buildSignaling,
  });
  client.on("connectionrequest", (name) => {
    if (typeof name !== "string") return Promise.resolve(false);
    return Promise.resolve(
      role === "owner"
        ? name.startsWith("gopher-tester-")
        : name.startsWith("gopher-owner-" + keyId.slice(0, 18)),
    );
  });
  client.on("mqttconnected", () => {
    online?.();
  });
  client.on("connectedtopeer", (name) => {
    if (typeof name === "string") peer(name, true);
  });
  client.on("disconnectedfrompeer", (name) => {
    if (typeof name === "string") peer(name, false);
  });
  client.on("dm", (data, sender) => {
    if (typeof sender !== "string" || !roster.test(sender)) return;
    message(data, sender);
  });
  await client.load();
  return {
    send(data, target) {
      client.sendRTCDM(JSON.stringify(data), target);
    },
    close() {
      client.disconnect();
    },
  };
}

let connection: Promise<Peer> | undefined;
const ownerPeers = new Set<string>();
const waiting = new Map<string, Pending>();
const ready = new Set<() => void>();
let idle = 0;

function ownerLink(keyId: string): Promise<Peer> {
  connection ??= connectOwnerPeer(
    "tester",
    keyId,
    (raw, sender) => {
      if (!ownerPeers.has(sender) || typeof raw !== "string" || raw.length > 2400) return;
      try {
        const message: unknown = JSON.parse(raw);
        if (object(message) && message.version === 1 && typeof message.transfer === "string") {
          waiting.get(message.transfer)?.(message);
        }
      } catch {
        // Ignore malformed or unsolicited data.
      }
    },
    (name, connected) => {
      if (!name.startsWith("gopher-owner-" + keyId.slice(0, 18))) return;
      if (connected) {
        ownerPeers.add(name);
        for (const wake of ready) wake();
      } else ownerPeers.delete(name);
    },
  ).catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

function cleanUpLink(): void {
  window.clearTimeout(idle);
  idle = window.setTimeout(() => {
    if (waiting.size || ready.size) return;
    void connection
      ?.then((peer) => {
        peer.close();
      })
      .catch(() => undefined);
    connection = undefined;
    ownerPeers.clear();
  }, 45_000);
}

async function waitForPeer(signal: AbortSignal): Promise<void> {
  if (ownerPeers.size || signal.aborted) return;
  await new Promise<void>((resolve) => {
    const finish = (): void => {
      signal.removeEventListener("abort", finish);
      ready.delete(finish);
      resolve();
    };
    ready.add(finish);
    signal.addEventListener("abort", finish, { once: true });
  });
}

async function sendFragments(
  peer: Peer,
  target: string,
  transfer: string,
  kind: EnvelopeKind,
  payload: string,
  signal: AbortSignal,
): Promise<void> {
  const total = Math.ceil(payload.length / fragmentSize);
  if (total < 1 || total > maxFragments) return;
  for (let index = 0; index < total; index++) {
    if (signal.aborted) return;
    peer.send(
      {
        version: 1,
        transfer,
        kind,
        index,
        total,
        part: payload.slice(index * fragmentSize, (index + 1) * fragmentSize),
      },
      target,
    );
    if (total > 1) await new Promise((resolve) => setTimeout(resolve, 7));
  }
}

async function receipt(
  transfer: string,
  authenticate: (reply: unknown) => Promise<Record<string, unknown> | undefined>,
  signal: AbortSignal,
) {
  return await new Promise<Record<string, unknown> | undefined>((resolve) => {
    const clear = (): void => {
      waiting.delete(transfer);
      signal.removeEventListener("abort", cancel);
    };
    const cancel = (): void => {
      clear();
      resolve(undefined);
    };
    if (signal.aborted) {
      cancel();
      return;
    }
    signal.addEventListener("abort", cancel, { once: true });
    waiting.set(transfer, (message) => {
      void authenticate(message).then((valid) => {
        if (!valid || signal.aborted) return;
        clear();
        resolve(valid);
      });
    });
  });
}

function linkBeforeDeadline(keyId: string, signal: AbortSignal): Promise<Peer | undefined> {
  if (signal.aborted) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const cancel = (): void => {
      signal.removeEventListener("abort", cancel);
      resolve(undefined);
    };
    signal.addEventListener("abort", cancel, { once: true });
    void ownerLink(keyId).then((peer) => {
      signal.removeEventListener("abort", cancel);
      resolve(signal.aborted ? undefined : peer);
    }, cancel);
  });
}

export async function askOwner(kind: EnvelopeKind, payload: unknown, outer?: AbortSignal) {
  const owner = await ownerKey();
  if (!owner || outer?.aborted) return;
  const signal = outer
    ? combinedAbort(outer, AbortSignal.timeout(timeout))
    : AbortSignal.timeout(timeout);
  const transfer = crypto.randomUUID();
  try {
    const peer = await linkBeforeDeadline(owner.id, signal);
    if (!peer) return;
    await waitForPeer(signal);
    if (signal.aborted) return;
    const target = ownerPeers.values().next().value;
    if (!target) return;
    const request = await sealForOwner(kind, transfer, payload, owner);
    if (!request) return;
    const reply = receipt(transfer, request.authenticate, signal);
    await sendFragments(peer, target, transfer, kind, JSON.stringify(request.envelope), signal);
    return await reply;
  } catch {
    return undefined;
  } finally {
    cleanUpLink();
  }
}
