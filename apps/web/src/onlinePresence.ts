/** Anonymous, best-effort presence over RTChat's MQTT broker, without creating a WebRTC mesh. */
import { activityCountry, subscribeActivityCountry } from "./activityCountry";
import {
  ActivityPeers,
  activeMatchPulse,
  type MatchPresence,
  activityPulse,
  type ActivityCounts,
  type ActivityPhase,
} from "./publicActivityWire";
import { digestSha256 } from "./sha256";
import { buildSignaling } from "./signalingConfig";

const interval = 30_000;
export const presenceLifetime = 120_000;
const limit = 10_000;
const epoch = 86_400_000;

export function presenceId(
  storage: Pick<Storage, "getItem" | "setItem">,
  now: number,
  key = "gopher-online-id-v1",
): string {
  const day = String(Math.floor(now / epoch)) + ":";
  const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  try {
    const previous = storage.getItem(key);
    if (previous?.startsWith(day) && /^[a-f0-9]{24}$/.test(previous.slice(day.length)))
      return previous.slice(day.length);
    storage.setItem(key, day + id);
  } catch {
    // If site storage is unavailable, this document still gets an anonymous session ID.
  }
  return id;
}

export class PresencePeers {
  private readonly expiry = new Map<string, number>();

  receive(text: string, now: number): boolean {
    if (text.length !== 25 || !/^[hq][a-f0-9]{24}$/.test(text)) return false;
    const id = text.slice(1);
    this.count(now);
    this.expiry.delete(id);
    if (this.expiry.size < limit) this.expiry.set(id, now + presenceLifetime);
    return text[0] === "q";
  }

  count(now: number): number {
    for (const [id, until] of this.expiry) {
      if (until > now) break;
      this.expiry.delete(id);
    }
    return this.expiry.size;
  }
}

interface MqttConnection {
  on(event: "close" | "connect" | "error", callback: () => void): void;
  on(
    event: "message",
    callback: (topic: string, packet: Uint8Array, message?: { retain?: boolean }) => void,
  ): void;
  subscribe(topic: string, callback: (error?: Error | null) => void): void;
  publish(topic: string, packet: string, options: { qos: 0; retain: false }): void;
  end(force: boolean): void;
}
interface RtChatPresenceApi {
  RTCConfig: { getDefaults(): { mqtt: { broker: string } } };
  MQTTLoader: new (settings: { compression: { enabled: false } }) => {
    load(): Promise<{ connect(url: string, options: object): MqttConnection }>;
  };
}

let mqttLibrary:
  | Promise<{
      mqtt: Awaited<ReturnType<InstanceType<RtChatPresenceApi["MQTTLoader"]>["load"]>>;
      broker: string;
    }>
  | undefined;

export function loadMqtt(): NonNullable<typeof mqttLibrary> {
  mqttLibrary ??= (async () => {
    const url = new URL(import.meta.env.BASE_URL + "vendor/rtchat.esm.min.js", location.href).href;
    // Same vendored SDK and MQTT loader as the room connection.
    const sdk = (await import(/* @vite-ignore */ url)) as RtChatPresenceApi;
    const mqtt = await new sdk.MQTTLoader({ compression: { enabled: false } }).load();
    return { mqtt, broker: sdk.RTCConfig.getDefaults().mqtt.broker };
  })().catch((error: unknown) => {
    mqttLibrary = undefined;
    throw error;
  });
  return mqttLibrary;
}

export interface OnlineSummary {
  count: number;
  activity: ActivityCounts;
}

type ActivityState = {
  phase: ActivityPhase;
  publicRoom?: string | undefined;
  match?: MatchPresence | undefined;
};

export async function connectOnlinePresence(
  id: string,
  countryId: string,
  matchId: string,
  signal: AbortSignal,
  onCount: (summary: OnlineSummary | undefined) => void,
  current: () => ActivityState,
  allowed: () => boolean = () => true,
): Promise<void> {
  const [{ mqtt, broker }, digest] = await Promise.all([
    loadMqtt(),
    digestSha256(new TextEncoder().encode(new URL(import.meta.env.BASE_URL, location.origin).href)),
  ]);
  if (signal.aborted || !allowed()) return;
  const scope = Array.from(digest.slice(0, 12), (n) => n.toString(16).padStart(2, "0")).join("");
  const topic = "gopher-online-v1-" + scope;
  const { broker: endpoint, ...credentials } = buildSignaling.mqtt ?? { broker };
  const conn = mqtt.connect(endpoint, {
    ...credentials,
    clean: true,
    queueQoSZero: false,
    resubscribe: false,
    reconnectPeriod: 8_000,
  });
  const decoder = new TextDecoder();
  let peers = new PresencePeers();
  let activity = new ActivityPeers();
  let active = false;
  let lastReply = 0;
  let cycle = 0;
  let lastActivity = "";
  let lastMatch: MatchPresence | undefined;
  let notice = 0;

  function report(): void {
    const now = Date.now();
    onCount({ count: peers.count(now), activity: activity.summary(now) });
  }

  function send(text: string): void {
    activity.receive(text, Date.now());
    conn.publish(topic, text, { qos: 0, retain: false });
  }

  function announceCountry(): void {
    if (!active || !allowed()) return;
    const choice = activityCountry();
    send("c" + countryId + (choice || "--"));
  }
  const countryChanged = subscribeActivityCountry(() => {
    announceCountry();
    if (active) report();
  });

  function announceActivity(force = false): void {
    if (!active || !allowed()) return;
    const { phase, publicRoom, match } = current();
    if (match !== lastMatch || (force && match)) {
      lastMatch = match;
      send(activeMatchPulse(matchId, match));
      report();
    }
    const body = activityPulse(id, phase, publicRoom);
    if (force || body !== lastActivity) {
      lastActivity = body;
      send(body);
      report();
    }
  }

  function announce(kind: "h" | "q"): void {
    if (!active || !allowed()) return;
    const body = kind + id;
    peers.receive(body, Date.now());
    conn.publish(topic, body, { qos: 0, retain: false });
    announceActivity(true);
    if (activityCountry()) announceCountry();
    report();
  }

  conn.on("error", () => {
    // Connection failures are handled by MQTT's reconnect loop, never by the room.
  });
  conn.on("connect", () => {
    const version = ++cycle;
    conn.subscribe(topic, (error) => {
      if (error || signal.aborted || version !== cycle) return;
      peers = new PresencePeers();
      activity = new ActivityPeers();
      active = true;
      announce("q");
    });
  });
  conn.on("close", () => {
    cycle++;
    active = false;
    if (!signal.aborted) onCount(undefined);
  });
  function isActivity(value: string): boolean {
    return value.startsWith("v") || value.startsWith("c") || value.startsWith("m");
  }

  const acceptingUpdates = () => active && allowed();
  conn.on("message", (name, packet, message) => {
    if (!acceptingUpdates() || name !== topic || packet.length > 138 || message?.retain) return;
    const value = decoder.decode(packet);
    const now = Date.now();
    if (isActivity(value)) {
      activity.receive(value, now);
      report();
      return;
    }
    const query = peers.receive(value, now);
    if (query && value.slice(1) !== id && now - lastReply >= 1_000) {
      lastReply = now;
      announce("h");
    } else report();
  });
  const monitor = new MutationObserver(() => {
    if (notice || !active) return;
    notice = window.setTimeout(() => {
      notice = 0;
      announceActivity();
    }, 650);
  });
  const root = document.getElementById("root");
  if (root)
    monitor.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-game-phase", "data-public-waiting", "data-active-match"],
    });
  const heartbeat = window.setInterval(() => {
    announce("h");
  }, interval);
  function foreground(): void {
    if (document.visibilityState === "visible") announce("q");
  }
  document.addEventListener("visibilitychange", foreground);
  signal.addEventListener(
    "abort",
    () => {
      active = false;
      countryChanged();
      monitor.disconnect();
      window.clearTimeout(notice);
      window.clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", foreground);
      conn.end(true);
    },
    { once: true },
  );
}
