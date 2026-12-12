/** An optional-work budget. Never wrap room commands, score delivery, or voice in this gate. */
import { backgroundAssetPolicy } from "./backgroundAssetPolicy";

export const recoveryMs = 8_000;
export const quietMs = 3_000;
const sampleMs = 750;

interface NetworkHints {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
}

export function constrainedLink(hints?: NetworkHints): boolean {
  return (
    backgroundAssetPolicy(hints) !== "full" ||
    Boolean(hints?.downlink && hints.downlink < 1.5) ||
    Boolean(hints?.rtt && hints.rtt >= 600)
  );
}

export function supplementalAllowed({
  now,
  quietSince,
  recoveryUntil,
  busy,
}: {
  now: number;
  quietSince: number;
  recoveryUntil: number;
  busy: boolean;
}): boolean {
  return !busy && now >= recoveryUntil && now - quietSince >= quietMs;
}

let requiredRoom = false;
let pending = 0;
let roomDiscoveryPending = 0;
let quietSince = Infinity;
let recoveryUntil = 0;
let monitor = false;
let running = false;
const listeners = new Set<(ready: boolean) => void>();

function browserBusy(): boolean {
  if (document.hidden || !navigator.onLine || pending || roomDiscoveryPending) return true;
  if (constrainedLink((navigator as Navigator & { connection?: NetworkHints }).connection ?? {}))
    return true;
  if (
    document.querySelector(
      '[data-game-phase="aim"], [data-game-phase="reveal"], .wardrobe-view[data-preview="loading"]',
    )
  )
    return true;
  return (
    requiredRoom &&
    !document.querySelector('[data-optional-room-ready="true"] [data-game-phase="lobby"]')
  );
}

/** Cheap gate for scheduled callbacks; recheck foreground state before doing work. */
export function canRunSupplemental(): boolean {
  if (!monitor || !running) return false;
  if (!browserBusy()) return true;
  renew();
  return false;
}

function report(next: boolean): void {
  if (running === next) return;
  running = next;
  for (const listener of listeners) listener(next);
}

function renew(): void {
  quietSince = Infinity;
  report(false);
}

function sample(): void {
  if (!monitor) return;
  const now = performance.now();
  const busy = browserBusy();
  if (busy) quietSince = Infinity;
  else if (!Number.isFinite(quietSince)) quietSince = now;
  report(supplementalAllowed({ now, quietSince, recoveryUntil, busy }));
}

export function requireReadyRoom(required: boolean): void {
  if (requiredRoom === required) return;
  requiredRoom = required;
  renew();
}

/** Abort optional connections while a foreground room is finding or connecting to peers. */
export function holdForRoomDiscovery(): () => void {
  roomDiscoveryPending++;
  renew();
  let holding = true;
  return () => {
    if (!holding) return;
    holding = false;
    roomDiscoveryPending--;
  };
}

/** Track the actual priority download/decode promises, not time since a screen mounted. */
export function priorityWork<T>(work: () => Promise<T>): Promise<T> {
  pending++;
  renew();
  return Promise.resolve()
    .then(work)
    .finally(() => {
      pending--;
    });
}

/** Stop on severe frame/main-thread stall; only recover after an uninterrupted quiet period. */
export function monitorSupplementalBudget(): () => void {
  monitor = true;
  function pressure(): void {
    recoveryUntil = performance.now() + recoveryMs;
    renew();
  }
  function longTasks(): PerformanceObserver | undefined {
    if (
      typeof PerformanceObserver !== "function" ||
      !PerformanceObserver.supportedEntryTypes.includes("longtask")
    )
      return undefined;
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      if (entries.some((entry) => entry.duration >= 100) || entries.length >= 3) pressure();
    });
    observer.observe({ entryTypes: ["longtask"] });
    return observer;
  }
  const tasks = longTasks();
  const phases = new MutationObserver(() => {
    if (running && browserBusy()) renew();
  });
  const root = document.getElementById("root");
  if (root)
    phases.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-game-phase", "data-optional-room-ready", "data-preview"],
    });
  // A tiny periodically sampled frame window detects GPU/animation lag
  // without installing a permanent per-frame loop.
  let frame = 0;
  let probeAt = 0;
  function probeFrames(): void {
    let previous: number | undefined;
    let slow = 0;
    let measured = 0;
    const collect = (at: number) => {
      frame = 0;
      if (document.hidden || browserBusy()) return;
      if (previous !== undefined) {
        measured++;
        if (at - previous >= 44) slow++;
      }
      previous = at;
      if (slow >= 4) pressure();
      else if (measured < 7) frame = window.requestAnimationFrame(collect);
    };
    frame = window.requestAnimationFrame(collect);
  }
  let tick = performance.now();
  const timer = window.setInterval(() => {
    const now = performance.now();
    if (!document.hidden && now - tick >= sampleMs + 120) pressure();
    tick = now;
    sample();
    if (!frame && !browserBusy() && now >= probeAt) {
      probeAt = now + 4_000;
      probeFrames();
    }
  }, sampleMs);
  const signals: [EventTarget, string][] = [
    [document, "visibilitychange"],
    [window, "offline"],
    [window, "online"],
  ];
  const link = (navigator as Navigator & { connection?: EventTarget }).connection;
  if (link) signals.push([link, "change"]);
  for (const [target, event] of signals) target.addEventListener(event, renew);
  sample();
  return () => {
    monitor = false;
    renew();
    tasks?.disconnect();
    phases.disconnect();
    window.clearInterval(timer);
    window.cancelAnimationFrame(frame);
    for (const [target, event] of signals) target.removeEventListener(event, renew);
  };
}

export function onSupplementalBudget(listener: (ready: boolean) => void): () => void {
  listeners.add(listener);
  listener(canRunSupplemental());
  return () => {
    listeners.delete(listener);
  };
}

/** No forced timeout: if there is no idle slot, supplemental IO doesn't get to cut the line. */
export function supplementalIdle(run: () => void, allowed = canRunSupplemental): () => void {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(() => {
      if (allowed()) run();
    });
    return () => {
      cancelIdleCallback(id);
    };
  }
  const id = window.setTimeout(() => {
    if (allowed()) run();
  }, 30);
  return () => {
    window.clearTimeout(id);
  };
}

export function startOnSupplementalBudget(
  start: (signal: AbortSignal) => Promise<void>,
): () => void {
  let controller: AbortController | undefined;
  let cancelIdle: (() => void) | undefined;
  const stop = () => {
    cancelIdle?.();
    cancelIdle = undefined;
    controller?.abort();
    controller = undefined;
  };
  const unlisten = onSupplementalBudget((ready) => {
    if (!ready) {
      stop();
      return;
    }
    cancelIdle = supplementalIdle(() => {
      const lease = new AbortController();
      controller = lease;
      void start(lease.signal).catch(() => undefined);
    });
  });
  return () => {
    unlisten();
    stop();
  };
}
