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
  kind: "module" | "timeout";
  at: number;
}
function parseFailure(raw: string): Failure | undefined {
  const data = JSON.parse(raw) as Partial<Failure> | null;
  if (!data || typeof data.at !== "number" || !Number.isFinite(data.at)) return;
  const { id, build, kind } = data;
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return;
  if (typeof build !== "string" || !/^(?:[a-f0-9]{7,64})?$/.test(build)) return;
  if (kind !== "module" && kind !== "timeout") return;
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

function startBootReporter(root: HTMLElement): void {
  const session = crypto.randomUUID();
  const life = new AbortController();
  let next = 0;
  let busy = false;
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
    if (item) events.push({ id: item.id, key: "error.startup" });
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
    if (reply?.saved === true && failure && localStorage.getItem(bootKey) === failure.raw) {
      localStorage.removeItem(bootKey);
    }
  }
  function shouldSend(visible: boolean, failure: ReturnType<typeof savedFailure>): boolean {
    if (!navigator.onLine || (!visible && !failure)) return false;
    return failure?.raw !== attemptedFailure || Date.now() >= next;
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
    if (!shouldSend(visible, failure)) return;
    busy = true;
    attemptedFailure = failure?.raw;
    next = Date.now() + retryMs;
    void transmit(visible, failure)
      .catch(() => undefined)
      .finally(() => {
        busy = false;
        if (root.hasChildNodes() && !savedFailure()) stop();
      });
  }
  const timer = window.setInterval(evaluate, 2_000);
  const unsubscribe = subscribeTelemetryConsent(() => {
    if (!telemetryEnabled()) stop();
  });
  window.addEventListener("online", evaluate);
  evaluate();
}

const root = hostRoot();
if (root && pinnedOwnerConfigured && telemetryEnabled()) startBootReporter(root);
