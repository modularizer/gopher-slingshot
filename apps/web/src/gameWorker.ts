/** Keep installed and browser sessions on the latest complete offline build. */
import { showUpdateReturnNotice } from "./updateReturnNotice";
import { createUpdateNotice } from "./gameWorkerNotice";

const updateCheckMs = 120_000;
const activateUpdate = "GOPHER_ACTIVATE_UPDATE";
const deferRefreshSelector =
  '[data-game-phase="aim"], [data-game-phase="reveal"], [data-game-phase="complete"], .match-results, .room-setup, .calibration-dialog[open]';

const warmOffline = "GOPHER_WARM_OFFLINE";
const reportBuild = "GOPHER_BUILD_REVISION";
const revisionPattern = /^[a-f0-9]{40,64}$/;

function loadedBuild(): string | undefined {
  const revision = document.querySelector<HTMLMetaElement>(
    'meta[name="gopher-build-revision"]',
  )?.content;
  return revision && revisionPattern.test(revision) ? revision : undefined;
}

function deferRefresh(): boolean {
  return document.querySelector(deferRefreshSelector) !== null;
}

function canCheck(): boolean {
  return document.visibilityState === "visible" && navigator.onLine;
}

async function publishedBuild(base: string): Promise<string | undefined> {
  try {
    const found = await fetch(base + "street-view-lab/current-build.json", {
      cache: "no-store",
      signal: AbortSignal.timeout(3_000),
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
  let checking = false;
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
    checking = true;
    try {
      await checkInstalled(registration, base, refresh, retrySoon);
    } finally {
      checking = false;
    }
  }
  const wake = (): void => {
    void check();
  };
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("focus", wake);
  window.addEventListener("pageshow", wake);
  window.addEventListener("online", wake);
  window.setInterval(wake, updateCheckMs);
  wake();
  return retrySoon;
}

function refreshCachedPage(
  controller: ServiceWorker | null,
  current: string | undefined,
  served: string | undefined,
  refresh: (worker: ServiceWorker) => void,
): boolean {
  if (!controller || !current || !served || served === current) return false;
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
): Promise<void> {
  const current = loadedBuild();
  const checkingDeploy = current ? publishedBuild(base) : undefined;
  // register() owns the initial installation; update() is the explicit launch/resume check.
  if (registration.active) {
    await registration.update().catch((error: unknown) => {
      console.debug("Game update check did not complete.", error);
    });
  }
  const controller = navigator.serviceWorker.controller;
  const [served, published] = await Promise.all([
    current ? servedBuild(controller) : undefined,
    checkingDeploy,
  ]);
  if (refreshCachedPage(controller, current, served, refresh)) return;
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
      if (deferRefresh()) return;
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
      deferRefresh() ||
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
    if (pendingReload) {
      if (deferRefresh() || document.visibilityState !== "visible") observeUntilSafe();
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
  const worker = navigator.serviceWorker;
  const controlled = worker.controller !== null;
  const { watchCandidate, markUpdated } = refreshAfterActivation(worker);
  const register = (): void => {
    void worker
      .register(base + "sw.js", { updateViaCache: "none" })
      .then((registration) => {
        const retry = keepBuildFresh(registration, base, markUpdated);
        watchWaiting(registration, watchCandidate, retry);
        // This is opportunistic. It never holds up the worker's activation or an active round.
        window.setTimeout(() => {
          if (canCheck() && !deferRefresh()) worker.controller?.postMessage(warmOffline);
        }, 3_000);
      })
      .catch((error: unknown) => {
        console.warn("Offline game setup did not complete.", error);
      });
  };
  if (controlled) {
    register();
    return;
  }
  // A first install is lower priority, but never wait for unrelated assets or ads to finish.
  // An existing registration may be present before Safari attaches its controller.
  if (typeof worker.getRegistration !== "function") {
    window.setTimeout(register, 1_200);
    return;
  }
  void worker.getRegistration(base).then((existing) => {
    if (existing) register();
    else window.setTimeout(register, 1_200);
  }, register);
}
