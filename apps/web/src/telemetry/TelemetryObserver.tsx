/** Contribute anonymous public counters, without recording a navigation or player history. */
import { useEffect, useSyncExternalStore } from "react";
import { recentDiagnosticErrors } from "../diagnostics/diagnosticErrors";
import { subscribeTelemetryConsent, telemetryEnabled } from "../telemetryConsent";
import { startTelemetryTiming } from "./elapsedTelemetry";
import { registerPlaySignals } from "./playSignals";
import { roundCounter, type TelemetryKey, type TelemetryScreen } from "./telemetryEvents";
import {
  hasHistoryEnrollment,
  sendPrivateHistoryEvent,
  startPrivateHistory,
  subscribeHistoryEnrollment,
  releasePrivateGame,
} from "./privateHistory";
import { waitForScreenReady, watchAssetPerformance } from "./loadTelemetry";
import { takeRecoveryCounts } from "./recoveryCounts";

const screens: readonly (readonly [string, TelemetryScreen])[] = [
  [".guide-topics", "faq"],
  [".guide-dialog[open], .guide-page", "guide"],
  [".calibration-dialog[open]", "calibration"],
  [".aim-globe-dialog[open]", "aim-globe"],
  [".phone-controller", "controller"],
  [".game-diagnostics", "diagnostics"],
  [".settings-dialog[open]", "settings"],
  [".room-setup", "setup"],
  [".match-results, [data-game-phase='complete']", "results"],
  ["[data-review-phase='scores'], [data-review-phase='globe']", "standings"],
  ["[data-game-phase='reveal'], [data-review-phase='replay']", "replay"],
  ["[data-game-phase='aim']", "aim"],
  [".room-lobby-landing, .room-connecting", "lobby"],
  [".room-entrance", "home"],
];

function currentScreen(): TelemetryScreen | undefined {
  for (const [selector, screen] of screens) {
    if (document.querySelector(selector)) return screen;
  }
  return undefined;
}

function currentRound(): number | undefined {
  const value = document
    .querySelector("[data-telemetry-round]")
    ?.getAttribute("data-telemetry-round");
  return value ? Number(value) : undefined;
}

function listenForCounters(signal: AbortSignal, rootId: string, enabled: boolean): void {
  const root = document.getElementById(rootId);
  if (!root || signal.aborted) return;
  let last: TelemetryScreen | undefined;
  let dwell: ReturnType<typeof startTelemetryTiming>;
  let lastRound: number | undefined;
  let home = false;
  let connected = false;
  let started = false;
  let publish: ((key: TelemetryKey) => void) | undefined;
  const waiting: TelemetryKey[] = [];
  const flushPrivate = startPrivateHistory(signal);
  const stopAssetWatch = watchAssetPerformance();
  let waitForScene: ReturnType<typeof waitForScreenReady>;
  function send(key: TelemetryKey): void {
    if (signal.aborted || !telemetryEnabled()) return;
    sendPrivateHistoryEvent(key);
    if (!enabled) return;
    if (connected) publish?.(key);
    else if (!started && waiting.length < 128) waiting.push(key);
  }
  function exit(): void {
    if (last) send(`exit.${last}`);
    if (lastRound !== undefined) {
      const counter = roundCounter(lastRound, "exit");
      if (counter) send(counter);
    }
  }
  let tick = 0;
  const sentErrors = new Set<TelemetryKey>();

  function trackScreen(screen: TelemetryScreen): void {
    dwell?.finish("left");
    dwell = startTelemetryTiming(`screen.${screen}`);
    waitForScene?.stop();
    waitForScene = waitForScreenReady(screen);
  }
  function checkLoad(): void {
    if (waitForScene?.check()) waitForScene = undefined;
  }
  function reportScreen(): void {
    if (signal.aborted) return;
    const screen = currentScreen();
    const atHome = Boolean(document.querySelector(".room-entrance"));
    if (atHome && !home) {
      if (last && last !== "guide" && last !== "settings") exit();
      // A first-run guide overlays the home page: both are genuine entry points.
      releasePrivateGame();
      send("screen.home");
    }
    home = atHome;
    lastRound = currentRound();
    if (!screen || screen === last) {
      checkLoad();
      return;
    }
    trackScreen(screen);
    last = screen;
    checkLoad();
    if (screen !== "home") send(`screen.${screen}`);
  }
  function errorOnce(key: TelemetryKey): void {
    if (sentErrors.has(key)) return;
    sentErrors.add(key);
    send(key);
  }
  const release = registerPlaySignals(send);
  reportScreen();
  if (recentDiagnosticErrors().includes("Startup module could not load"))
    errorOnce("error.startup");
  // Queue only a small startup burst in memory while the optional connection opens.
  if (enabled)
    void import("./telemetryTransport")
      .then(({ createTelemetryPublisher }) => {
        if (signal.aborted) return;
        publish = createTelemetryPublisher(signal, (online) => {
          connected = online;
          if (!online || signal.aborted || !telemetryEnabled()) return;
          started = true;
          for (const key of waiting.splice(0)) publish?.(key);
          for (const key of takeRecoveryCounts()) send(key);
        });
      })
      .catch(() => undefined);
  const changes = new MutationObserver(() => {
    if (tick) return;
    tick = window.setTimeout(() => {
      tick = 0;
      reportScreen();
    }, 160);
  });
  changes.observe(root, {
    attributes: true,
    attributeFilter: [
      "data-game-phase",
      "data-review-phase",
      "data-telemetry-round",
      "open",
      "data-scene",
      "data-live",
      "data-preview",
      "data-match-globe",
    ],
    childList: true,
    subtree: true,
  });
  const leave = (event: PageTransitionEvent): void => {
    dwell?.finish("left");
    dwell = undefined;
    if (event.persisted) {
      flushPrivate?.();
      return;
    }
    if (connected || flushPrivate) exit();
    flushPrivate?.();
  };
  const runtime = (event: Event): void => {
    errorOnce(event instanceof ErrorEvent ? "error.runtime" : "error.network");
  };
  const rejection = (): void => {
    errorOnce("error.runtime");
  };
  const graphics = (): void => {
    errorOnce("error.graphics");
  };
  const restore = (event: PageTransitionEvent): void => {
    if (event.persisted && last) dwell = startTelemetryTiming(`screen.${last}`);
  };
  window.addEventListener("pagehide", leave);
  window.addEventListener("pageshow", restore);
  window.addEventListener("error", runtime, true);
  window.addEventListener("unhandledrejection", rejection);
  window.addEventListener("webglcontextlost", graphics, true);
  signal.addEventListener(
    "abort",
    () => {
      release();
      dwell?.stop();
      waitForScene?.stop();
      stopAssetWatch();
      changes.disconnect();
      window.clearTimeout(tick);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("error", runtime, true);
      window.removeEventListener("unhandledrejection", rejection);
      window.removeEventListener("webglcontextlost", graphics, true);
    },
    { once: true },
  );
}

export function TelemetryObserver({
  enabled,
  rootId = "root",
  privateEnabled = enabled,
}: {
  enabled: boolean;
  rootId?: string;
  privateEnabled?: boolean;
}): null {
  const reporting = useSyncExternalStore(subscribeTelemetryConsent, telemetryEnabled);
  const enrolled = useSyncExternalStore(subscribeHistoryEnrollment, hasHistoryEnrollment);
  useEffect(() => {
    if (!reporting || (!enabled && !(privateEnabled && enrolled))) return;
    const session = new AbortController();
    listenForCounters(session.signal, rootId, enabled);
    return () => {
      session.abort();
    };
  }, [enabled, enrolled, privateEnabled, reporting, rootId]);
  return null;
}
