/** A small independent reporter for the static startup screen, even if React never loads. */
import { pinnedOwnerConfigured } from "../feedback/ownerEnvelope";
import { askOwner } from "../feedback/ownerRelay";
import { subscribeTelemetryConsent, telemetryEnabled } from "../telemetryConsent";
import { privateHistoryProfile, privateInstallId } from "./historyIdentity";

const bootKey = "gopher-pending-boot-failure-v1";
const retryMs = 30_000;
const maxAge = 24 * 60 * 60 * 1000;

interface Failure {
  id: string;
  build: string;
  kind: "module" | "timeout" | "runtime";
  at: number;
}
function validKind(kind: unknown): kind is Failure["kind"] {
  return kind === "module" || kind === "timeout" || kind === "runtime";
}

function parseFailure(raw: string): Failure | undefined {
  const data = JSON.parse(raw) as Partial<Failure> | null;
  if (!data || typeof data.at !== "number" || !Number.isFinite(data.at)) return;
  const { id, build, kind } = data;
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return;
  if (typeof build !== "string" || !/^(?:[a-f0-9]{7,64})?$/.test(build)) return;
  if (!validKind(kind)) return;
  return { at: data.at, id, build, kind };
}

function savedFailure(): { data: Failure; raw: string } | undefined {
  try {
    const raw = localStorage.getItem(bootKey);
    if (!raw || raw.length > 255) return;
    const data = parseFailure(raw);
    if (!data) return;
    const age = Date.now() - data.at;
    if (age < 0 || age > maxAge) {
      localStorage.removeItem(bootKey);
      return;
    }
    return { data, raw };
  } catch {
    return undefined;
  }
}

function hostRoot(): HTMLElement | undefined {
  try {
    if (parent === window || !parent.document.getElementById("gopher-boot")) return;
    return parent.document.getElementById("root") ?? undefined;
  } catch {
    return undefined;
  }
}

function startupStatus(root: HTMLElement, message: string): void {
  const status = root.ownerDocument.getElementById("gopher-report-status");
  if (!status) return;
  status.setAttribute("data-reporter", "");
  status.textContent = message;
}

function startBootReporter(root: HTMLElement): void {
  const session = crypto.randomUUID();
  const life = new AbortController();
  let next = 0;
  let busy = false;
  let failureConfirmed = false;
  let attemptedFailure: string | undefined;
  const hostBuild = root.ownerDocument.querySelector<HTMLMetaElement>(
    'meta[name="gopher-build-revision"]',
  )?.content;
  const stop = (): void => {
    life.abort();
    window.clearInterval(timer);
    unsubscribe();
    window.removeEventListener("online", evaluate);
  };
  async function transmit(
    visible: boolean,
    failure: ReturnType<typeof savedFailure>,
  ): Promise<void> {
    const events: { id: string; key: string }[] = visible
      ? [{ id: crypto.randomUUID(), key: "session.visible" }]
      : [];
    const item = failure?.data;
    if (item)
      events.push({
        id: item.id,
        key: item.kind === "runtime" ? "diagnostic.runtime-other" : "error.startup",
      });
    const reply = await askOwner(
      "history",
      {
        batch: {
          version: 1,
          device: privateInstallId(),
          profile: privateHistoryProfile(item?.build ?? hostBuild),
          session,
          events,
        },
      },
      life.signal,
    );
    if (life.signal.aborted) return;
    acknowledge(reply?.saved === true, failure);
  }
  function acknowledge(saved: boolean, failure: ReturnType<typeof savedFailure>): void {
    if (saved && failure && localStorage.getItem(bootKey) === failure.raw) {
      localStorage.removeItem(bootKey);
      failureConfirmed = true;
    }
    if (failureConfirmed) startupStatus(root, "Startup report saved.");
    else if (saved) startupStatus(root, "Diagnostics connected.");
    else startupStatus(root, "Collector hasn’t confirmed receipt. Retrying…");
  }
  function shouldSend(visible: boolean, failure: ReturnType<typeof savedFailure>): boolean {
    if (!navigator.onLine || (!visible && !failure)) return false;
    return failure?.raw !== attemptedFailure || Date.now() >= next;
  }
  function showPending(message: string): void {
    if (!failureConfirmed) startupStatus(root, message);
  }
  function evaluate(): void {
    if (busy || !telemetryEnabled()) return;
    const failure = savedFailure();
    const mounted = root.hasChildNodes();
    if (mounted && !failure) {
      stop();
      return;
    }
    const visible = !mounted && !root.ownerDocument.hidden;
    if (!navigator.onLine) showPending("Offline. Diagnostics will retry when connected.");
    if (!shouldSend(visible, failure)) return;
    busy = true;
    attemptedFailure = failure?.raw;
    next = Date.now() + retryMs;
    showPending("Waiting for the diagnostics collector…");
    void transmit(visible, failure)
      .catch(() => {
        if (!life.signal.aborted)
          startupStatus(root, "Diagnostics couldn’t send from this browser.");
      })
      .finally(() => {
        busy = false;
        if (root.hasChildNodes() && !savedFailure()) stop();
      });
  }
  const timer = window.setInterval(evaluate, 2_000);
  const unsubscribe = subscribeTelemetryConsent(() => {
    if (!telemetryEnabled()) {
      startupStatus(root, "Diagnostics are off.");
      stop();
    }
  });
  window.addEventListener("online", evaluate);
  evaluate();
}

const root = hostRoot();
if (root && telemetryEnabled()) {
  if (pinnedOwnerConfigured) startBootReporter(root);
  else startupStatus(root, "No diagnostics collector is configured.");
}
