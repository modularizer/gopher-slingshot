/** Contribute anonymous public counters, without recording a navigation or player history. */
import { useEffect, useSyncExternalStore } from "react";
import { recentDiagnosticErrors } from "../diagnostics/diagnosticErrors";
import { subscribeTelemetryConsent, telemetryEnabled } from "../telemetryConsent";
import { registerPlaySignals } from "./playSignals";
import type { TelemetryKey, TelemetryScreen } from "./telemetryEvents";

const screens: readonly (readonly [string, TelemetryScreen])[] = [
  [".guide-dialog[open]", "guide"],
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

function listenForCounters(
  signal: AbortSignal,
  create: (sig: AbortSignal, connected: (status: boolean) => void) => (key: TelemetryKey) => void,
): void {
  const root = document.getElementById("root");
  if (!root || signal.aborted) return;
  let last: TelemetryScreen | undefined;
  let connected = false;
  let tick = 0;
  const sentErrors = new Set<TelemetryKey>();

  function reportScreen(): void {
    if (!connected || signal.aborted) return;
    const screen = currentScreen();
    if (!screen || screen === last) return;
    if (screen === "home" && last && last !== "guide" && last !== "settings") send(`exit.${last}`);
    last = screen;
    send(`screen.${screen}`);
  }
  function errorOnce(key: TelemetryKey): void {
    if (!connected || sentErrors.has(key)) return;
    sentErrors.add(key);
    send(key);
  }
  const send = create(signal, (online) => {
    connected = online;
    if (!online) return;
    reportScreen();
    if (recentDiagnosticErrors().includes("Startup module could not load"))
      errorOnce("error.startup");
  });
  const release = registerPlaySignals((key) => {
    if (connected) send(key);
  });
  const changes = new MutationObserver(() => {
    if (tick) return;
    tick = window.setTimeout(() => {
      tick = 0;
      reportScreen();
    }, 160);
  });
  changes.observe(root, {
    attributes: true,
    attributeFilter: ["data-game-phase", "data-review-phase", "open"],
    childList: true,
    subtree: true,
  });
  const leave = (event: PageTransitionEvent): void => {
    if (!event.persisted && last) send(`exit.${last}`);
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
  window.addEventListener("pagehide", leave);
  window.addEventListener("error", runtime, true);
  window.addEventListener("unhandledrejection", rejection);
  window.addEventListener("webglcontextlost", graphics, true);
  signal.addEventListener(
    "abort",
    () => {
      release();
      changes.disconnect();
      window.clearTimeout(tick);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("error", runtime, true);
      window.removeEventListener("unhandledrejection", rejection);
      window.removeEventListener("webglcontextlost", graphics, true);
    },
    { once: true },
  );
}

export function TelemetryObserver({ enabled }: { enabled: boolean }): null {
  const reporting = useSyncExternalStore(subscribeTelemetryConsent, telemetryEnabled);
  useEffect(() => {
    if (!enabled || !reporting) return;
    const session = new AbortController();
    void import("./telemetryTransport")
      .then(({ createTelemetryPublisher }) => {
        listenForCounters(session.signal, createTelemetryPublisher);
      })
      .catch(() => undefined);
    return () => {
      session.abort();
    };
  }, [enabled, reporting]);
  return null;
}
