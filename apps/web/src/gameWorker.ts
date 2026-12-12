/** Keep installed and browser sessions on the latest complete offline build. */
import { showUpdateReturnNotice } from "./updateReturnNotice";
import { createUpdateNotice } from "./gameWorkerNotice";
import { combinedAbort } from "./combinedAbort";
import {
  afterUpdatePreferenceWrite,
  gameUpdatesAllowed,
  subscribeOfflinePlay,
  syncUpdatePreference,
} from "./offlinePlay";
import { keepStarterGagsWarm } from "./gagWorkerWarmup";
import { deferUpdates, outsideGameplay, watchUpdateSafety } from "./updateSafety";

const updateCheckMs = 120_000;
const activateUpdate = "GOPHER_ACTIVATE_UPDATE";
const warmOffline = "GOPHER_WARM_OFFLINE";
const reportBuild = "GOPHER_BUILD_REVISION";
const revisionPattern = /^[a-f0-9]{40,64}$/;

function loadedBuild(): string | undefined {
  const revision = document.querySelector<HTMLMetaElement>(
    'meta[name="gopher-build-revision"]',
  )?.content;
  return revision && revisionPattern.test(revision) ? revision : undefined;
}

function canCheck(stop?: AbortSignal): boolean {
  return (
    gameUpdatesAllowed() &&
    !stop?.aborted &&
    document.visibilityState === "visible" &&
    navigator.onLine &&
    !deferUpdates()
  );
}

async function publishedBuild(base: string, stop: AbortSignal): Promise<string | undefined> {
  try {
    const found = await fetch(base + "street-view-lab/current-build.json", {
      cache: "no-store",
      signal: combinedAbort(stop, AbortSignal.timeout(3_000)),
    });
    if (!found.ok) return undefined;
    const body = (await found.json()) as { revision?: unknown };
    return typeof body.revision === "string" && revisionPattern.test(body.revision)
      ? body.revision
      : undefined;
  } catch {
    return undefined;
  }
}

function servedBuild(controller: ServiceWorker | null): Promise<string | undefined> {
  return new Promise((resolve) => {
    if (!controller || typeof controller.postMessage !== "function") {
      resolve(undefined);
      return;
    }
    const { port1, port2 } = new MessageChannel();
    const timeout = window.setTimeout(() => {
      finish();
    }, 650);
    function finish(revision?: string): void {
      window.clearTimeout(timeout);
      port1.close();
      resolve(revision);
    }
    port1.onmessage = (event: MessageEvent<unknown>) => {
      const revision = event.data;
      finish(typeof revision === "string" && revisionPattern.test(revision) ? revision : undefined);
    };
    try {
      controller.postMessage(reportBuild, [port2]);
    } catch {
      finish();
    }
  });
}

function keepBuildFresh(
  registration: ServiceWorkerRegistration,
  base: string,
  refresh: (worker: ServiceWorker) => void,
): () => void {
  let previousCheck = -Infinity;
  let checking: AbortController | undefined;
  let recentRetries = 0;
  let retry: number | undefined;
  const retrySoon = (): void => {
    if (retry !== undefined || recentRetries >= 4) return;
    retry = window.setTimeout(
      () => {
        retry = undefined;
        recentRetries++;
        void check(true);
      },
      2_000 * (recentRetries + 1),
    );
  };
  async function check(retrying = false): Promise<void> {
    if (!canCheck() || checking) return;
    const now = performance.now();
    // Android often emits focus, visibility and pageshow together on resume.
    if (now - previousCheck < 1_500) return;
    previousCheck = now;
    if (!retrying) recentRetries = 0;
    const lifetime = new AbortController();
    checking = lifetime;
    try {
      await checkInstalled(registration, base, refresh, retrySoon, lifetime.signal);
    } finally {
      checking = undefined;
      if (lifetime.signal.aborted && canCheck()) wake();
    }
  }
  const wake = (): void => {
    void check();
  };
  const policyChanged = (blocked: boolean): void => {
    if (blocked || !gameUpdatesAllowed()) {
      checking?.abort();
      if (retry !== undefined) window.clearTimeout(retry);
      retry = undefined;
    } else {
      previousCheck = -Infinity;
      afterUpdatePreferenceWrite(wake);
    }
  };
  watchUpdateSafety(policyChanged);
  subscribeOfflinePlay(() => {
    policyChanged(deferUpdates());
  });
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("focus", wake);
  window.addEventListener("pageshow", wake);
  window.addEventListener("online", wake);
  window.setInterval(wake, updateCheckMs);
  afterUpdatePreferenceWrite(wake);
  return retrySoon;
}

function refreshCachedPage(
  controller: ServiceWorker | null,
  current: string | undefined,
  served: string | undefined,
  published: string | undefined,
  refresh: (worker: ServiceWorker) => void,
): boolean {
  // An old worker can still control a document that loaded the newest build from the network.
  if (!controller || !current || !served || served !== published || served === current)
    return false;
  refresh(controller);
  return true;
}

function retryStaggeredDeploy(
  current: string | undefined,
  published: string | undefined,
  registration: ServiceWorkerRegistration,
  retrySoon: () => void,
): void {
  if (registration.waiting?.state === "installed") registration.waiting.postMessage(activateUpdate);
  if (current && published && current !== published && !registration.installing) retrySoon();
}

async function checkInstalled(
  registration: ServiceWorkerRegistration,
  base: string,
  refresh: (worker: ServiceWorker) => void,
  retrySoon: () => void,
  signal: AbortSignal,
): Promise<void> {
  const current = loadedBuild();
  const checkingDeploy = current ? publishedBuild(base, signal) : undefined;
  // register() owns the initial installation; update() is the explicit launch/resume check.
  if (registration.active) {
    await registration.update().catch((error: unknown) => {
      console.debug("Game update check did not complete.", error);
    });
  }
  if (!canCheck(signal)) return;
  const controller = navigator.serviceWorker.controller;
  const [served, published] = await Promise.all([
    current ? servedBuild(controller) : undefined,
    checkingDeploy,
  ]);
  if (!canCheck(signal)) return;
  if (refreshCachedPage(controller, current, served, published, refresh)) return;
  retryStaggeredDeploy(current, published, registration, retrySoon);
}

function watchWaiting(
  registration: ServiceWorkerRegistration,
  waiting: (worker?: ServiceWorker) => void,
  retry: () => void,
): void {
  let watched: ServiceWorker | undefined;
  const watch = (): void => {
    const candidate = registration.installing ?? registration.waiting;
    if (!candidate || candidate === watched || !registration.active) return;
    watched = candidate;
    const sync = (): void => {
      // A failed install goes redundant, not ready; first-time offline setup stays silent.
      if (watched === candidate) waiting(candidate.state === "installed" ? candidate : undefined);
      if (candidate.state === "redundant") retry();
      if (candidate.state === "activated" || candidate.state === "redundant")
        candidate.removeEventListener("statechange", sync);
    };
    candidate.addEventListener("statechange", sync);
    sync();
  };
  registration.addEventListener("updatefound", watch);
  watch();
}

function refreshAfterActivation(worker: ServiceWorkerContainer) {
  let current = worker.controller;
  let pendingReload: ServiceWorker | undefined;
  let reloading = false;
  let restartChosen = false;
  let waiting: ServiceWorker | undefined;
  let waitingVisible = false;
  let watch: MutationObserver | undefined;
  // A waiting worker and its later controller use the same ServiceWorker identity.
  const dismissed = new WeakSet<ServiceWorker>();

  function reload(): void {
    if (reloading) return;
    reloading = true;
    watch?.disconnect();
    location.reload();
  }

  function indicatedUpdate(): ServiceWorker | undefined {
    return (waitingVisible ? waiting : undefined) ?? pendingReload;
  }

  const notice = createUpdateNotice(
    () => {
      if (deferUpdates() || !gameUpdatesAllowed()) return;
      const update = indicatedUpdate();
      if (update && update === pendingReload) reload();
      else if (update?.state === "installed") {
        restartChosen = true;
        renderNotice();
        update.postMessage(activateUpdate);
      }
    },
    () => {
      const update = indicatedUpdate();
      if (update) dismissed.add(update);
      notice();
    },
  );

  function renderNotice(): void {
    const update = indicatedUpdate();
    if (
      !update ||
      dismissed.has(update) ||
      !gameUpdatesAllowed() ||
      deferUpdates() ||
      document.visibilityState === "hidden"
    ) {
      notice();
      return;
    }
    if (update === pendingReload) notice("deferred");
    else notice(restartChosen ? "activating" : "waiting");
  }

  function applyWhenSafe(): void {
    if (reloading) return;
    if (!gameUpdatesAllowed()) {
      notice();
      return;
    }
    if (pendingReload) {
      if (deferUpdates() || document.visibilityState !== "visible") observeUntilSafe();
      else {
        reload();
        return;
      }
    }
    renderNotice();
  }

  function observeUntilSafe(): void {
    const root = document.getElementById("root");
    if (!watch && root) {
      watch = new MutationObserver(applyWhenSafe);
      watch.observe(root, {
        subtree: true,
        childList: true,
        attributeFilter: ["data-game-phase", "open"],
      });
    }
  }

  worker.addEventListener("controllerchange", () => {
    const next = worker.controller;
    if (!next || next === current) return;
    // The initial offline setup takes control without interrupting the page.
    const replaced = current !== null;
    current = next;
    if (replaced) markUpdated(next);
  });
  function markUpdated(next: ServiceWorker): void {
    pendingReload = next;
    applyWhenSafe();
  }
  document.addEventListener("visibilitychange", applyWhenSafe);
  window.addEventListener("focus", applyWhenSafe);
  subscribeOfflinePlay(applyWhenSafe);

  let pendingNotice: number | undefined;
  function watchCandidate(candidate?: ServiceWorker): void {
    window.clearTimeout(pendingNotice);
    waiting = candidate;
    restartChosen = false;
    waitingVisible = false;
    renderNotice();
    if (!candidate) return;
    observeUntilSafe();
    // Normally the worker auto-activates; only show an action if it's actually waiting.
    pendingNotice = window.setTimeout(() => {
      if (waiting !== candidate) return;
      waitingVisible = true;
      renderNotice();
    }, 850);
  }
  return { watchCandidate, markUpdated };
}

export function registerGameWorker(base: string): void {
  showUpdateReturnNotice();
  if (!("serviceWorker" in navigator)) return;
  syncUpdatePreference();
  const worker = navigator.serviceWorker;
  keepStarterGagsWarm(worker);
  const controlled = worker.controller !== null;
  const { watchCandidate, markUpdated } = refreshAfterActivation(worker);
  function connect(registration: ServiceWorkerRegistration): void {
    const retry = keepBuildFresh(registration, base, markUpdated);
    watchWaiting(registration, watchCandidate, retry);
    window.setTimeout(() => {
      if (canCheck()) worker.controller?.postMessage(warmOffline);
    }, 3_000);
  }
  function register(): void {
    if (!gameUpdatesAllowed()) return;
    outsideGameplay(() => {
      if (!gameUpdatesAllowed()) return;
      void worker
        .register(base + "sw.js", { updateViaCache: "none" })
        .then(connect)
        .catch((error: unknown) => {
          console.warn("Offline game setup did not complete.", error);
        });
    });
  }
  // Reuse a browser's existing registration. Calling register() every launch could itself
  // check for an update before we know whether this tab is still in a live room.
  if (typeof worker.getRegistration === "function") {
    void worker.getRegistration(base).then((existing) => {
      if (existing) connect(existing);
      else {
        const stop = subscribeOfflinePlay(() => {
          if (gameUpdatesAllowed()) afterUpdatePreferenceWrite(register);
        });
        window.setTimeout(() => {
          afterUpdatePreferenceWrite(register);
        }, 1_200);
        worker.addEventListener("controllerchange", stop, { once: true });
      }
    }, register);
    return;
  }
  if (controlled) register();
  else window.setTimeout(register, 1_200);
}
