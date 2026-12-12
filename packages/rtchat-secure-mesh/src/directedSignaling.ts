/** Route stock RTChat SDP and ICE envelopes to the intended peer without changing its WebRTC data channels. */
type Broker = {
  publish(topic: string, payload: string, options: { retain: false; qos: 0 }): void;
  subscribe(topic: string, callback: (error?: Error | null) => void): void;
};
type RtcLink = { peerConnection: { readonly localDescription: { readonly sdp: string } | null } };

export interface DirectedRtchatClient {
  readonly topic: string;
  readonly name: string;
  readonly rtcConnections: Readonly<Record<string, RtcLink | undefined>>;
  readonly client?: Broker;
  postPubliclyToMQTTServer(kind: string, data: unknown): void;
  _onMQTTMessage(topic: string, packet: Uint8Array): void;
  on(event: "mqttconnected", callback: () => void): unknown;
}

function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : undefined;
}

function iceFragment(value: unknown): unknown {
  if (value && typeof value === "object" && "usernameFragment" in value)
    return value.usernameFragment;
  return undefined;
}

function candidateTarget(client: DirectedRtchatClient, value: unknown): string | undefined {
  const fragment = iceFragment(value);
  if (typeof fragment !== "string" || !fragment.length || fragment.length > 256) return;
  const needle = "a=ice-ufrag:" + fragment;
  // Each PC's local ICE username identifies the negotiation that created the candidate.
  const matches = Object.entries(client.rtcConnections).filter(([, connection]) =>
    connection?.peerConnection.localDescription?.sdp.split(/\r?\n/u).includes(needle),
  );
  return matches.length === 1 ? matches[0]?.[0] : undefined;
}

function targetFor(client: DirectedRtchatClient, kind: string, data: unknown): string | undefined {
  if (kind === "RTCIceCandidate") return candidateTarget(client, data);
  const body = object(data);
  if (!body) return;
  const target = kind === "RTCOffer" ? object(body.offer)?.target : body.target;
  return typeof target === "string" ? target : undefined;
}
const isSignal = (kind: string) =>
  kind === "RTCOffer" || kind === "RTCAnswer" || kind === "RTCIceCandidate";
const inboxFor = (scope: string, peer: string) => scope + "/direct-v1/" + encodeURIComponent(peer);

/**
 * Install before loading the pinned RTChat build, with compression disabled.
 * Start dialing after `ready` resolves. Every member must opt in on the isolated room topic.
 */
export function attachDirectedRtchatSignaling(
  client: DirectedRtchatClient,
  allowed: (peer: string) => boolean,
): { readonly ready: Promise<void> } {
  const inbox = inboxFor(client.topic, client.name);
  const receive = client._onMQTTMessage.bind(client);
  const publish = client.postPubliclyToMQTTServer.bind(client);
  const ready = new Promise<void>((resolve, reject) => {
    client.on("mqttconnected", () => {
      const broker = client.client;
      if (!broker) {
        reject(new Error("Missing RTChat MQTT client"));
        return;
      }
      broker.subscribe(inbox, (error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  });
  client._onMQTTMessage = (topic, packet) => {
    receive(topic === inbox ? client.topic : topic, packet);
  };
  client.postPubliclyToMQTTServer = (kind, data) => {
    if (!isSignal(kind)) {
      publish(kind, data);
      return;
    }
    if (kind === "RTCIceCandidate" && data === null) return;
    const target = targetFor(client, kind, data);
    if (!target) {
      publish(kind, data);
      return;
    }
    if (!allowed(target)) return;
    client.client?.publish(
      inboxFor(client.topic, target),
      JSON.stringify({ sender: client.name, timestamp: Date.now(), subtopic: kind, data }),
      { retain: false, qos: 0 },
    );
  };
  return { ready };
}
