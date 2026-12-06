/** Best-effort one-way public counters on a dedicated RTChat topic, independent of rooms. */
import { loadMqtt } from "../onlinePresence";
import { digestSha256 } from "../sha256";
import { buildSignaling } from "../signalingConfig";
import { isTelemetryKey, readTelemetryPacket, type TelemetryKey } from "./telemetryEvents";

interface PacketMeta {
  retain?: boolean;
}

export interface TelemetryConnection {
  on(event: "close" | "connect" | "error", callback: () => void): void;
  on(
    event: "message",
    callback: (topic: string, packet: Uint8Array, meta?: PacketMeta) => void,
  ): void;
  subscribe(topic: string, callback: (error?: Error | null) => void): void;
  publish(topic: string, value: string, options: { qos: 0; retain: false }): void;
  end(force: boolean): void;
}

type ConnectionState = (connected: boolean) => void;

export type TelemetrySend = (key: TelemetryKey) => void;

export const telemetryTopicPrefix = "gopher-telemetry-v1-";

export async function telemetryTopic(deployment: string): Promise<string> {
  const digest = await digestSha256(new TextEncoder().encode(deployment));
  const suffix = Array.from(digest.slice(0, 12), (byte) => byte.toString(16).padStart(2, "0"));
  return telemetryTopicPrefix + suffix.join("");
}

function stopped(signal: AbortSignal): boolean {
  return signal.aborted;
}

async function openTelemetry(signal: AbortSignal) {
  if (stopped(signal)) return;
  const [{ mqtt, broker }, topic] = await Promise.all([
    loadMqtt(),
    telemetryTopic(new URL(import.meta.env.BASE_URL, location.origin).href),
  ]);
  if (stopped(signal)) return;
  const { broker: endpoint, ...credentials } = buildSignaling.mqtt ?? { broker };
  const connection: TelemetryConnection = mqtt.connect(endpoint, {
    ...credentials,
    clean: true,
    queueQoSZero: false,
    resubscribe: false,
    reconnectPeriod: 8_000,
    connectTimeout: 10_000,
  });
  signal.addEventListener(
    "abort",
    () => {
      connection.end(true);
    },
    { once: true },
  );
  return { connection, topic };
}

/** Publish exactly one safe counter. Offline and pre-connect sends are intentionally dropped. */
export function bindTelemetryPublisher(
  connection: TelemetryConnection,
  topic: string,
  signal: AbortSignal,
  onConnected?: ConnectionState,
): TelemetrySend {
  let active = false;
  const offline = (): void => {
    active = false;
    if (!signal.aborted) onConnected?.(false);
  };
  connection.on("close", offline);
  connection.on("error", offline);
  connection.on("connect", () => {
    if (signal.aborted) return;
    active = true;
    onConnected?.(true);
  });
  return (key) => {
    if (signal.aborted || !active || !isTelemetryKey(key)) return;
    try {
      connection.publish(topic, key, { qos: 0, retain: false });
    } catch {
      offline();
    }
  };
}

export function createTelemetryPublisher(
  signal: AbortSignal,
  onConnected?: ConnectionState,
): TelemetrySend {
  let send: TelemetrySend | undefined;
  void openTelemetry(signal).then(
    (opened) => {
      if (!opened || signal.aborted) return;
      send = bindTelemetryPublisher(opened.connection, opened.topic, signal, onConnected);
    },
    () => {
      if (!signal.aborted) onConnected?.(false);
    },
  );
  return (key) => {
    send?.(key);
  };
}

/** The public topic has no authentication. Bound a visible collector's flood processing. */
const maxEventsPerSecond = 1_200;
function incomingBudget(): () => boolean {
  let second = -1;
  let accepted = 0;
  return () => {
    const index = Math.floor(performance.now() / 1000);
    if (index !== second) {
      second = index;
      accepted = 0;
    }
    accepted += 1;
    return accepted <= maxEventsPerSecond;
  };
}

export function bindTelemetryListener(
  connection: TelemetryConnection,
  topic: string,
  signal: AbortSignal,
  onCount: (key: TelemetryKey) => void,
  onConnected?: ConnectionState,
): void {
  let active = false;
  let cycle = 0;
  const allowed = incomingBudget();
  const offline = (): void => {
    cycle += 1;
    active = false;
    if (!signal.aborted) onConnected?.(false);
  };
  connection.on("close", offline);
  connection.on("error", offline);
  connection.on("connect", () => {
    if (signal.aborted) return;
    const version = ++cycle;
    connection.subscribe(topic, (error) => {
      if (signal.aborted || version !== cycle) return;
      active = !error;
      onConnected?.(active);
    });
  });
  connection.on("message", (name, packet, meta) => {
    if (!active || signal.aborted || name !== topic || meta?.retain || !allowed()) return;
    const key = readTelemetryPacket(packet);
    if (key) onCount(key);
  });
}

/** Open only while the dashboard is collecting; there is no broker history. */
export function listenTelemetry(
  signal: AbortSignal,
  onCount: (key: TelemetryKey) => void,
  onConnected?: ConnectionState,
): void {
  void openTelemetry(signal).then(
    (opened) => {
      if (!opened || signal.aborted) return;
      bindTelemetryListener(opened.connection, opened.topic, signal, onCount, onConnected);
    },
    () => {
      if (!signal.aborted) onConnected?.(false);
    },
  );
}
