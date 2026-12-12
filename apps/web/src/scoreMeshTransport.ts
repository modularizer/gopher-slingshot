/** Reusable bounded ring mesh: MQTT discovery and ICE; payloads travel over WebRTC. */
import { loadMqtt } from "./onlinePresence";
import { buildSignaling } from "./signalingConfig";
import { meshDiscoveryLimit, meshNeighbors } from "./scoreMeshTopology";
import {
  decodeMeshSignal,
  isLinkSignal,
  type LinkSignal,
  type PresenceSignal,
} from "./scoreMeshWire";
import { ScoreMeshLink } from "./scoreMeshLink";

type Broker = ReturnType<Awaited<ReturnType<typeof loadMqtt>>["mqtt"]["connect"]>;
export type MeshConnectionEvent = (event: "online" | "peer" | "lost") => void;
const heartbeatMs = 10_000;
const lifetimeMs = 32_000;
const reconcileMs = 500;
const mqttOptions = { qos: 0, retain: false } as const;

function attemptId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}

export class ScoreMeshTransport {
  private members = new Map<string, number>();
  private links = new Map<string, ScoreMeshLink>();
  private nextDial = new Map<string, number>();
  private offline = true;
  private closed = false;
  private lastHere = 0;
  private readonly heartbeat = window.setInterval(() => {
    this.announce("here");
  }, heartbeatMs);
  private readonly repair = window.setInterval(() => {
    this.reconcile();
  }, reconcileMs);

  private constructor(
    private readonly broker: Broker,
    private readonly topic: string,
    private readonly self: string,
    private readonly onMessage: (message: unknown, sender: string) => void,
    private readonly connection: MeshConnectionEvent,
    private readonly rings: 1 | 2 | 3,
  ) {
    const inbox = this.inbox(self);
    broker.on("error", () => {
      /* MQTT reconnects independently of open data channels. */
    });
    broker.on("close", () => {
      this.offline = true;
    });
    broker.on("connect", () => {
      broker.subscribe(inbox, (error) => {
        if (error || this.closed) return;
        broker.subscribe(topic, (error) => {
          if (error || this.closed) return;
          this.offline = false;
          this.announce("hello");
          this.connection("online");
        });
      });
    });
    broker.on("message", (channel, packet, meta) => {
      if (this.closed || meta?.retain) return;
      const signal = decodeMeshSignal(packet);
      if (!signal || signal.from === self) return;
      if (channel === topic && !isLinkSignal(signal)) this.presence(signal);
      else if (channel === inbox && isLinkSignal(signal)) this.receive(signal);
    });
    window.addEventListener("pagehide", this.leaving);
  }

  static async connect(
    topic: string,
    id: string,
    onMessage: (message: unknown, sender: string) => void,
    connection: MeshConnectionEvent,
    rings: 1 | 2 | 3 = 3,
    signal?: AbortSignal,
  ): Promise<ScoreMeshTransport> {
    const { mqtt, broker: fallback } = await loadMqtt();
    signal?.throwIfAborted();
    const { broker, ...credentials } = buildSignaling.mqtt ?? { broker: fallback };
    const link = mqtt.connect(broker, {
      ...credentials,
      clean: true,
      queueQoSZero: false,
      reconnectPeriod: 4000,
      resubscribe: false,
    });
    return new ScoreMeshTransport(link, topic, id, onMessage, connection, rings);
  }

  private inbox(id: string): string {
    return this.topic + "/" + id;
  }

  private announce(kind: "here" | "hello" | "bye"): void {
    if (!this.offline && !this.closed)
      this.broker.publish(this.topic, JSON.stringify({ kind, from: this.self }), mqttOptions);
  }

  private presence(signal: PresenceSignal): void {
    if (signal.kind === "bye") this.members.delete(signal.from);
    else if (this.members.has(signal.from) || this.members.size < meshDiscoveryLimit - 1)
      this.members.set(signal.from, Date.now());
    if (signal.kind === "hello" && Date.now() - this.lastHere >= 300) {
      this.lastHere = Date.now();
      this.announce("here");
    }
  }

  private make(peer: string, attempt: string): ScoreMeshLink {
    const link = new ScoreMeshLink(
      attempt,
      this.self,
      (signal) => {
        if (!this.offline && this.links.get(peer) === link)
          this.broker.publish(this.inbox(peer), JSON.stringify(signal), mqttOptions);
      },
      (raw) => {
        if (this.links.get(peer) === link) this.onMessage(raw, peer);
      },
      () => {
        if (this.links.get(peer) === link) this.connection("peer");
      },
    );
    this.links.set(peer, link);
    return link;
  }

  private receive(signal: LinkSignal): void {
    const peer = signal.from;
    const desired = meshNeighbors(this.self, this.members.keys(), this.rings);
    if (!desired.has(peer)) return;
    const link = this.links.get(peer);
    if (link?.attempt === signal.attempt) link.receive(signal);
    else if (signal.kind === "sdp" && signal.description.type === "offer" && peer < this.self) {
      this.prune(desired);
      link?.close();
      this.make(peer, signal.attempt).receive(signal);
    }
  }

  private prune(desired: ReadonlySet<string>): void {
    for (const [peer, link] of this.links) {
      if (!desired.has(peer) || link.expired) {
        const wasOpen = link.open;
        this.links.delete(peer);
        link.close();
        if (wasOpen) this.connection("lost");
      }
    }
  }

  private expireMembers(now: number): void {
    for (const [peer, seen] of this.members) if (now - seen > lifetimeMs) this.members.delete(peer);
    for (const peer of this.nextDial.keys())
      if (!this.members.has(peer)) this.nextDial.delete(peer);
  }

  private reconcile(): void {
    // Losing signaling does not tear down a working mesh.
    if (this.offline || this.closed) return;
    const now = Date.now();
    this.expireMembers(now);
    const desired = meshNeighbors(this.self, this.members.keys(), this.rings);
    this.prune(desired);
    for (const peer of desired)
      if (this.self < peer && !this.links.has(peer) && now >= (this.nextDial.get(peer) ?? 0)) {
        this.nextDial.set(peer, now + 3_000);
        const link = this.make(peer, attemptId());
        void link.offer().catch(() => {
          link.close();
        });
      }
  }

  /** Connected neighbors are a small, bounded subset of the local mesh membership. */
  forEachPeer(visit: (peer: string) => void): void {
    for (const [peer, link] of this.links) if (link.open) visit(peer);
  }

  /** Nominate two members so loss of one tab need not isolate a grid cell. */
  isBridge(): boolean {
    this.expireMembers(Date.now());
    let preceding = 0;
    for (const peer of this.members.keys()) if (peer < this.self) preceding++;
    return !this.offline && !this.closed && preceding < 2;
  }

  send(text: string, except?: string): void {
    for (const [peer, link] of this.links) if (peer !== except) link.send(text);
  }

  sendSupplemental(text: string): void {
    for (const link of this.links.values()) link.send(text, 8192);
  }

  sendTo(text: string, peer: string): void {
    this.links.get(peer)?.send(text);
  }

  private leaving = (event: PageTransitionEvent): void => {
    if (!event.persisted) this.close();
  };
  close(): void {
    if (this.closed) return;
    this.announce("bye");
    this.closed = true;
    window.removeEventListener("pagehide", this.leaving);
    window.clearInterval(this.heartbeat);
    window.clearInterval(this.repair);
    for (const link of this.links.values()) link.close();
    this.links.clear();
    this.broker.end(false);
  }
}
