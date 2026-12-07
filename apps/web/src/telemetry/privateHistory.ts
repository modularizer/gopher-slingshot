/** Optional per-install QA history. Personal history and failures never enter public RTCChat. */
import type { TimingKey, TimingSample } from "./elapsedTelemetry";
import type { PermissionIssue } from "../devicePermissionRecovery";
import { activityCountry } from "../activityCountry";
import { pinnedOwnerConfigured } from "../feedback/ownerEnvelope";
import { askOwner } from "../feedback/ownerRelay";
import { feedbackEndpoint, parseFeedbackPrefix } from "../feedback/feedbackReceiver";
import { privateBrowserProfile } from "./privateBrowserProfile";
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
const deviceKey = "gopher-private-history-install-v1";
const listeners = new Set<() => void>();
type PrivateEvent = TelemetryKey | PrivateFailure | TimingKey;
let publish: ((key: PrivateEvent, timing?: TimingSample) => void) | undefined;
/** Prevent an old timing attempt from being delivered to a later enrollment. */
export function capturePrivateMeasurements():
  ((key: TimingKey, timing: TimingSample) => void) | undefined {
  const sender = publish;
  if (!sender) return undefined;
  return (key, timing) => {
    if (publish === sender) sender(key, timing);
  };
}
type GameScope = { local: string; id: Promise<string>; mode: "solo" | "group"; active: boolean };
let game: GameScope | undefined;
type Entry = { id: string; key: PrivateEvent; timing?: TimingSample; scope?: GameScope };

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

/** HMAC match context so a group game counts once, without sending its room, seed or link. */
async function matchId(secret: string, context: string): Promise<string> {
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    text.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, text.encode("gopher-private-game-v1:" + context)),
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
export function privateGameScope(matchKey: string, mode: "solo" | "group"): void {
  if (!historyEndpoint || !publish || game?.local === matchKey) return;
  const code = stored(secretKey);
  if (!validCode(code)) return;
  // A collector derives no room/code from the stored identifier. Solo games are separately scoped
  // to this install, so a copied invite that falls back to local play is not the same group match.
  const context = JSON.stringify([
    location.origin,
    mode,
    mode === "solo" ? stored(deviceKey) : "",
    matchKey,
  ]);
  const id = matchId(code, context).catch(() => crypto.randomUUID());
  game = { local: matchKey, id, mode, active: true };
  notePrivateFailure("game.started");
  if (!document.hidden) notePrivateFailure("session.visible");
}
export function markPrivateGameEnded(): void {
  if (!game?.active) return;
  game.active = false;
  if (!document.hidden) notePrivateFailure("session.visible");
}
export function releasePrivateGame(): void {
  if (!game) return;
  game = undefined;
  if (!document.hidden) notePrivateFailure("session.visible");
}
export function notePrivateCameraFailure(issue: PermissionIssue): void {
  const state =
    issue === "denied" || issue === "busy" || issue === "no-camera" ? issue : "unavailable";
  notePrivateFailure(`permission.camera.${state}`);
}
export function notePrivateFailure(key: PrivateFailure): void {
  publish?.(key);
}

function installId(): string {
  const existing = stored(deviceKey);
  if (/^[a-f\d-]{36}$/.test(existing)) return existing;
  const id = crypto.randomUUID();
  localStorage.setItem(deviceKey, id);
  return id;
}

function profile() {
  const ua = navigator.userAgent;
  const version = document.querySelector<HTMLMetaElement>(
    'meta[name="gopher-build-revision"]',
  )?.content;
  return {
    ...privateBrowserProfile(ua, navigator.maxTouchPoints),
    build: version && /^[a-f0-9]{7,64}$/.test(version) ? version : "",
    country: activityCountry(),
    form:
      matchMedia("(display-mode: standalone)").matches ||
      Reflect.get(navigator, "standalone") === true
        ? "installed"
        : "tab",
  };
}

/** Keep a tiny in-memory queue and drop failed batches. No background sync or persistent outbox. */
export function startPrivateHistory(signal: AbortSignal): (() => void) | undefined {
  const endpoint = historyEndpoint;
  const key = stored(secretKey);
  if (!endpoint || !validCode(key) || signal.aborted) return;
  let device: string;
  try {
    device = installId();
  } catch {
    return;
  }
  let inFlight = 0;
  const session = crypto.randomUUID();
  const pending: Entry[] = [];
  let timer = 0;
  const send = (event: PrivateEvent, timing?: TimingSample): void => {
    if (signal.aborted || pending.length >= 32) return;
    const scope = event.startsWith("session.") && !game?.active ? undefined : game;
    pending.push({
      key: event,
      id: crypto.randomUUID(),
      ...(scope ? { scope } : {}),
      ...(timing ? { timing } : {}),
    });
    if (!timer) timer = window.setTimeout(flush, 500);
  };
  function flush(): void {
    window.clearTimeout(timer);
    timer = 0;
    if (signal.aborted || pending.length === 0) return;
    const entries = pending.splice(0);
    void Promise.all(
      entries.map(async ({ key, id, scope, timing }) => ({
        key,
        id,
        ...(timing ? { timing } : {}),
        ...(scope ? { game: await scope.id, mode: scope.mode } : {}),
      })),
    )
      .then((events) => {
        const batch = { version: 1, device, session, profile: profile(), events };
        return sendBatch(batch);
      })
      .catch(() => undefined);
  }
  async function sendBatch(batch: unknown): Promise<void> {
    if (signal.aborted || inFlight >= 4) return;
    inFlight++;
    try {
      if (pinnedOwnerConfigured) {
        const request = { enrollment: key, batch };
        if ((await askOwner("history", request, signal))?.saved !== true) {
          await askOwner("history", request, signal);
        }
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
    } finally {
      inFlight--;
    }
  }
  const heartbeat = (): void => {
    if (!document.hidden) send("session.visible");
  };
  const visibility = (): void => {
    send(document.hidden ? "session.hidden" : "session.visible");
    if (document.hidden) flush();
  };
  const interval = window.setInterval(heartbeat, 30_000);
  document.addEventListener("visibilitychange", visibility);
  const hide = (): void => {
    send("session.hidden");
    flush();
  };
  window.addEventListener("pagehide", hide);
  heartbeat();
  signal.addEventListener(
    "abort",
    () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      pending.length = 0;
      if (publish === send) publish = undefined;
    },
    { once: true },
  );
  publish = send;
  return flush;
}

export function sendPrivateHistoryEvent(key: TelemetryKey): void {
  publish?.(key);
}
