/**
 * Where multiplayer signalling goes. By default RTChat uses its public MQTT broker and Google's
 * STUN servers; a deployment that runs its own (see deploy/signaling) sets these build-time
 * variables instead. Nothing here is secret: a static site ships them to every visitor.
 *
 * - `VITE_MQTT_BROKER`: a `wss://` WebSocket URL (`ws://` only for localhost).
 * - `VITE_MQTT_USERNAME`, `VITE_MQTT_PASSWORD`: optional broker credentials.
 * - `VITE_ICE_SERVERS`: optional JSON array of `{ urls, username?, credential? }`.
 */
export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}
export interface SignalingConfig {
  mqtt?: { broker: string; username?: string; password?: string };
  webrtc?: { iceServers: IceServer[] };
}
export interface SignalingEnv {
  VITE_MQTT_BROKER?: string | undefined;
  VITE_MQTT_USERNAME?: string | undefined;
  VITE_MQTT_PASSWORD?: string | undefined;
  VITE_ICE_SERVERS?: string | undefined;
}

function brokerUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol === "wss:" || (url.protocol === "ws:" && local)) return url.href;
  } catch {
    // Reported by the caller as an invalid value.
  }
  return undefined;
}

function isIceServer(value: unknown): value is IceServer {
  if (value === null || typeof value !== "object" || !("urls" in value)) return false;
  const { urls } = value;
  const text = (entry: unknown): boolean =>
    typeof entry === "string" && /^(stun|stuns|turn|turns):/.test(entry);
  return text(urls) || (Array.isArray(urls) && urls.length > 0 && urls.every(text));
}

function iceServers(value: string): IceServer[] | undefined {
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(isIceServer)) return parsed;
  } catch {
    // Reported by the caller as an invalid value.
  }
  return undefined;
}

type Warn = (message: string) => void;

function brokerSetting(env: SignalingEnv, warn: Warn): SignalingConfig["mqtt"] {
  const broker = env.VITE_MQTT_BROKER?.trim();
  if (!broker) return undefined;
  const href = brokerUrl(broker);
  if (!href) {
    warn("Ignoring VITE_MQTT_BROKER: it must be a wss:// URL (ws:// only for localhost).");
    return undefined;
  }
  const username = env.VITE_MQTT_USERNAME?.trim();
  return { broker: href, ...(username && { username, password: env.VITE_MQTT_PASSWORD ?? "" }) };
}

function iceSetting(env: SignalingEnv, warn: Warn): SignalingConfig["webrtc"] {
  const raw = env.VITE_ICE_SERVERS?.trim();
  if (!raw) return undefined;
  const servers = iceServers(raw);
  if (!servers)
    warn("Ignoring VITE_ICE_SERVERS: it must be a JSON array of stun:/turn: server objects.");
  return servers && { iceServers: servers };
}

/** The RTChat settings to override, or an empty object to keep its defaults. Bad values are reported, not used. */
export function signalingConfig(
  env: SignalingEnv,
  warn: Warn = (message) => {
    console.warn(message);
  },
): SignalingConfig {
  const mqtt = brokerSetting(env, warn);
  const webrtc = iceSetting(env, warn);
  return { ...(mqtt && { mqtt }), ...(webrtc && { webrtc }) };
}

/** The overrides for this build. */
export const buildSignaling: SignalingConfig = signalingConfig(import.meta.env);
