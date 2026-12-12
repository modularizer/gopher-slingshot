/** Optional per-install QA history. Personal history and failures never enter public RTCChat. */
import { combinedAbort } from "../combinedAbort";
import type { FrameSample } from "./frameTelemetry";
import type { ReadyScene } from "./loadTelemetry";
import type { TimingKey, TimingSample } from "./elapsedTelemetry";
import type { PermissionIssue } from "../devicePermissionRecovery";
import { subscribeTelemetryConsent, telemetryEnabled } from "../telemetryConsent";
import { ownerKey, pinnedOwnerConfigured } from "../feedback/ownerEnvelope";
import { askOwner } from "../feedback/ownerRelay";
import { feedbackEndpoint, parseFeedbackPrefix } from "../feedback/feedbackReceiver";
import { deviceKey, privateHistoryProfile, privateInstallId } from "./historyIdentity";
import type { CommsEvent } from "./commsTelemetry";
import type { TelemetryKey } from "./telemetryEvents";

export type PrivateDiagnostic =
  `diagnostic.${"gpu-lost" | "gpu-restored" | "bundle-load" | "script-load" | "style-load" | "image-load" | "media-load" | "other-resource" | "runtime-network" | "runtime-security" | "runtime-storage" | "runtime-type" | "runtime-other"}`;
export type PrivateFailure =
  | PrivateDiagnostic
  | "game.started"
  | "session.visible"
  | "session.hidden"
  | `permission.location.state-${"granted" | "denied" | "prompt" | "unknown"}`
  | `permission.location.${"requested" | "granted" | "denied" | "timeout" | "unavailable" | "unsupported"}`
  | `permission.motion.${"denied" | "timeout" | "interrupted" | "unavailable" | "insecure"}`
  | `permission.camera.${"denied" | "busy" | "no-camera" | "unavailable"}`;
const devHistoryEndpoint = pinnedOwnerConfigured
  ? undefined
  : parseFeedbackPrefix(feedbackEndpoint, import.meta.env.DEV);
export const historyEndpoint = pinnedOwnerConfigured ? "private-owner-rtc" : devHistoryEndpoint;
const secretKey = "gopher-private-history-enrollment-v1";
const listeners = new Set<() => void>();
type PrivateEvent = TelemetryKey | PrivateFailure | TimingKey | CommsEvent;
type PrivateSample = { timing?: TimingSample; frames?: FrameSample & { scene: ReadyScene } };
let publish: ((key: PrivateEvent, sample?: PrivateSample) => void) | undefined;
function publishSafely(sender: typeof publish, key: PrivateEvent, sample?: PrivateSample): void {
  try {
    sender?.(key, sample);
  } catch {
    // Optional browser APIs or a collector failure must not affect gameplay or permissions.
  }
}
/** Prevent an old timing attempt from being delivered to a later enrollment. */
export function capturePrivateMeasurements():
  ((key: TimingKey, timing: TimingSample) => void) | undefined {
  const sender = publish;
  if (!sender) return undefined;
  return (key, timing) => {
    if (publish === sender) publishSafely(sender, key, { timing });
  };
}
/** Render samples use only the pinned, encrypted owner transport. */
export function capturePrivateFrames():
  ((scene: ReadyScene, frames: FrameSample) => void) | undefined {
  const sender = publish;
  if (!pinnedOwnerConfigured || !sender || !telemetryEnabled()) return undefined;
  return (scene, frames) => {
    if (publish === sender && telemetryEnabled() && !document.hidden) {
      // New data is optional on a known event. Older collectors can still accept the batch.
      publishSafely(sender, "session.visible", { frames: { ...frames, scene } });
    }
  };
}
type GameScope = { local: string; mode: "solo" | "group"; active: boolean };
let game: GameScope | undefined;
let lobby: string | undefined;
type Entry = {
  id: string;
  key: PrivateEvent;
  sample?: PrivateSample;
  scope?: GameScope;
  lobby?: string;
};

function stored(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
function validCode(code: string): boolean {
  return /^[A-Za-z0-9_-]{32,128}$/.test(code);
}
export function invitedHistoryCode(): string {
  if (
    !historyEndpoint ||
    typeof location === "undefined" ||
    !location.hash.startsWith("#playtest=")
  )
    return "";
  const value = location.hash.slice("#playtest=".length);
  if (!validCode(value)) return "";
  return value;
}
export function clearHistoryInvite(): void {
  if (!invitedHistoryCode()) return;
  history.replaceState(history.state, "", location.pathname + location.search);
}

export async function validateHistoryEnrollment(input: string): Promise<boolean> {
  const key = input.trim();
  if (!historyEndpoint || !validCode(key)) return false;
  if (pinnedOwnerConfigured)
    return (await askOwner("enroll", { enrollment: key }))?.enrolled === true;
  if (!devHistoryEndpoint) return false;
  try {
    const response = await fetch(devHistoryEndpoint + "/history/enroll", {
      headers: { Authorization: "Bearer " + key },
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(6_000),
    });
    return response.status === 204;
  } catch {
    return false;
  }
}

export function privateHistoryAvailable(): boolean {
  return pinnedOwnerConfigured || hasHistoryEnrollment();
}

export function hasHistoryEnrollment(): boolean {
  return validCode(stored(secretKey));
}
export function subscribeHistoryEnrollment(listener: () => void): () => void {
  listeners.add(listener);
  const changed = (event: StorageEvent): void => {
    if (event.key === secretKey || event.key === null) listener();
  };
  window.addEventListener("storage", changed);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", changed);
  };
}
export function rememberHistoryEnrollment(value: string): boolean {
  const code = value.trim();
  if (code && !validCode(code)) return false;
  try {
    if (code) localStorage.setItem(secretKey, code);
    else {
      localStorage.removeItem(secretKey);
      localStorage.removeItem(deviceKey);
    }
  } catch {
    return false;
  }
  for (const listener of listeners) listener();
  return true;
}

/** Group only within this deployment/collector and generation. This is not a secret hash;
 * the entire ID and all event metadata travel only inside the sealed owner payload. */
async function matchId(secret: string, context: string, domain = "game"): Promise<string> {
  const text = new TextEncoder();
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      text.encode(JSON.stringify([`gopher-private-${domain}-v2`, secret, context])),
    ),
  ).slice(0, 16);
  const adjust = (index: number, mask: number, value: number): void => {
    bytes[index] = ((bytes[index] ?? 0) & mask) | value;
  };
  adjust(6, 0x0f, 0x40);
  adjust(8, 0x3f, 0x80);
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
export function privateLobbyScope(local: string): void {
  if (!historyEndpoint || !pinnedOwnerConfigured || lobby === local) return;
  game = undefined;
  lobby = local;
  if (!document.hidden) notePrivateFailure("session.visible");
}
export function privateGameScope(matchKey: string, mode: "solo" | "group"): void {
  if (!historyEndpoint || game?.local === matchKey) return;
  lobby = undefined;
  game = { local: matchKey, mode, active: true };
  notePrivateFailure("game.started");
  if (!document.hidden) notePrivateFailure("session.visible");
}
export function markPrivateGameEnded(): void {
  if (!game?.active) return;
  game.active = false;
  if (!document.hidden) notePrivateFailure("session.visible");
}
export function releasePrivateGame(): void {
  if (!game && !lobby) return;
  lobby = undefined;
  game = undefined;
  if (!document.hidden) notePrivateFailure("session.visible");
}
export function notePrivateCameraFailure(issue: PermissionIssue): void {
  const state =
    issue === "denied" || issue === "busy" || issue === "no-camera" ? issue : "unavailable";
  notePrivateFailure(`permission.camera.${state}`);
}
export function notePrivateFailure(key: PrivateFailure): void {
  publishSafely(publish, key);
}

/** Keep a tiny in-memory queue and drop failed batches. No background sync or persistent outbox. */
type HistoryDelivery =
  "idle" | "waiting" | "saved" | "unreachable" | "enrollment-required" | "storage-unavailable";
let delivery: HistoryDelivery = "idle";
const deliveryListeners = new Set<() => void>();
export const privateHistoryDelivery = (): HistoryDelivery => delivery;
export function subscribePrivateHistoryDelivery(listener: () => void): () => void {
  deliveryListeners.add(listener);
  return () => {
    deliveryListeners.delete(listener);
  };
}
function setDelivery(state: HistoryDelivery): void {
  if (delivery === state) return;
  delivery = state;
  for (const listener of deliveryListeners) listener();
}
async function sendOwnerBatch(batch: unknown, signal: AbortSignal): Promise<void> {
  const reply = await askOwner("history", { batch }, signal);
  if (signal.aborted) return;
  setDelivery(
    reply?.saved === true
      ? "saved"
      : reply?.enrollmentRequired === true
        ? "enrollment-required"
        : "unreachable",
  );
}
export function startPrivateHistory(outer: AbortSignal): (() => void) | undefined {
  const endpoint = historyEndpoint;
  const key = stored(secretKey);
  if (
    !endpoint ||
    (!pinnedOwnerConfigured && !validCode(key)) ||
    outer.aborted ||
    !telemetryEnabled()
  )
    return;
  const optedOut = new AbortController();
  const signal = combinedAbort(outer, optedOut.signal);
  let device: string;
  try {
    device = privateInstallId();
  } catch {
    setDelivery("storage-unavailable");
    return;
  }
  setDelivery("waiting");
  let inFlight = 0;
  const session = crypto.randomUUID();
  const pending: Entry[] = [];
  let timer = 0;
  const grouping = pinnedOwnerConfigured
    ? ownerKey()
        .then((owner) => owner?.id ?? "")
        .catch(() => "")
    : Promise.resolve(key);
  const group = (context: string, domain?: string) =>
    grouping.then((fingerprint) => matchId(fingerprint, context, domain));
  let lastGame: { scope: GameScope; id: Promise<string> } | undefined;
  function gameId(scope: GameScope): Promise<string> {
    if (lastGame?.scope !== scope) {
      const context = JSON.stringify([
        location.origin,
        scope.mode,
        scope.mode === "solo" ? device : "",
        scope.local,
      ]);
      lastGame = { scope, id: group(context).catch(() => crypto.randomUUID()) };
    }
    return lastGame.id;
  }
  let lastLobby: { local: string; id: Promise<string | undefined> } | undefined;
  function lobbyId(local: string): Promise<string | undefined> {
    if (lastLobby?.local !== local)
      lastLobby = {
        local,
        id: group(JSON.stringify([location.origin, local]), "lobby").catch(() => undefined),
      };
    return lastLobby.id;
  }
  function eventGameScope(event: PrivateEvent): GameScope | undefined {
    return event.startsWith("session.") && !game?.active ? undefined : game;
  }
  const send = (event: PrivateEvent, sample?: PrivateSample): void => {
    // Keep room for gameplay and failure events even if performance sampling finishes in a burst.
    if (signal.aborted || pending.length >= (sample?.frames ? 24 : 32)) return;
    const scope = eventGameScope(event);
    pending.push({
      key: event,
      id: crypto.randomUUID(),
      ...(scope ? { scope } : {}),
      ...(event === "session.visible" && lobby ? { lobby } : {}),
      ...(sample ? { sample } : {}),
    });
    if (!timer) timer = window.setTimeout(flush, 500);
  };
  function flush(): void {
    window.clearTimeout(timer);
    timer = 0;
    if (signal.aborted || pending.length === 0) return;
    const entries = pending.splice(0);
    // Reserve before any asynchronous work, not just before sending. Saturated
    // batches are dropped instead of queuing or retrying against gameplay.
    if (inFlight >= 4) return;
    inFlight++;
    void Promise.all(
      entries.map(async ({ key, id, scope, sample, lobby }) => {
        const resolvedLobby = lobby && (await lobbyId(lobby));
        return {
          key,
          id,
          ...sample,
          ...(scope ? { game: await gameId(scope), mode: scope.mode } : {}),
          ...(resolvedLobby ? { lobby: resolvedLobby } : {}),
        };
      }),
    )
      .then(async (events) => {
        if (signal.aborted) return;
        await sendBatch({ version: 1, device, session, profile: privateHistoryProfile(), events });
      })
      .finally(() => {
        inFlight--;
      })
      .catch(() => undefined);
  }
  async function sendBatch(batch: unknown): Promise<void> {
    if (pinnedOwnerConfigured) {
      await sendOwnerBatch(batch, signal);
    } else if (devHistoryEndpoint) {
      await fetch(devHistoryEndpoint + "/history", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
        body: JSON.stringify(batch),
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
        keepalive: true,
        signal,
      });
    }
  }
  const heartbeat = (): void => {
    if (!document.hidden) publishSafely(send, "session.visible");
  };
  const visibility = (): void => {
    publishSafely(send, document.hidden ? "session.hidden" : "session.visible");
    if (document.hidden) flush();
  };
  const interval = window.setInterval(heartbeat, 30_000);
  document.addEventListener("visibilitychange", visibility);
  const hide = (): void => {
    publishSafely(send, "session.hidden");
    flush();
  };
  window.addEventListener("pagehide", hide);
  if (game?.active) publishSafely(send, "game.started");
  heartbeat();
  signal.addEventListener(
    "abort",
    () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      pending.length = 0;
      if (publish === send) {
        publish = undefined;
        setDelivery("idle");
      }
    },
    { once: true },
  );
  const stopConsent = subscribeTelemetryConsent(() => {
    if (!telemetryEnabled()) optedOut.abort();
  });
  signal.addEventListener("abort", stopConsent, { once: true });
  publish = send;
  return flush;
}

export function sendPrivateHistoryEvent(key: TelemetryKey | CommsEvent): void {
  publishSafely(publish, key);
}
