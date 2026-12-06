/** Keep installed and browser sessions on the latest complete offline build. */
import { showUpdateReturnNotice } from "./updateReturnNotice";
import { createUpdateNotice } from "./gameWorkerNotice";

const updateCheckMs = 120_000;
const activateUpdate = "GOPHER_ACTIVATE_UPDATE";
const matchSelector =
  '[data-game-phase="aim"], [data-game-phase="reveal"], [data-game-phase="complete"], .match-results';

function keepBuildFresh(registration: ServiceWorkerRegistration, controlled: boolean): void {
  let previousCheck = -Infinity;
  const check = (): void => {
    if (document.visibilityState !== "visible" || !navigator.onLine) return;
    const now = performance.now();
    // Android often emits focus, visibility and pageshow together on resume.
    if (now - previousCheck < 1_500) return;
    previousCheck = now;
    void registration.update().catch((error: unknown) => {
      console.debug("Game update check did not complete.", error);
    });
  };
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
  window.addEventListener("pageshow", check);
  window.addEventListener("online", check);
  window.setInterval(check, updateCheckMs);
  if (controlled) check();
}

function watchWaiting(
  registration: ServiceWorkerRegistration,
  waiting: (worker?: ServiceWorker) => void,
): void {
  let watched: ServiceWorker | undefined;
  const watch = (): void => {
    const candidate = registration.installing ?? registration.waiting;
    if (!candidate || candidate === watched || !registration.active) return;
    watched = candidate;
    const sync = (): void => {
      // A failed install goes redundant, not ready; first-time offline setup stays silent.
      if (watched === candidate) waiting(candidate.state === "installed" ? candidate : undefined);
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
  let deferred = false;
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

  function inMatch(): boolean {
    return document.querySelector(matchSelector) !== null;
  }

  function indicatedUpdate(): ServiceWorker | undefined {
    return (waitingVisible ? waiting : undefined) ?? pendingReload;
  }

  const notice = createUpdateNotice(
    () => {
      if (inMatch()) return;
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
    if (!update || dismissed.has(update) || inMatch() || document.visibilityState === "hidden") {
      notice();
      return;
    }
    if (update === pendingReload) notice("deferred");
    else notice(restartChosen ? "activating" : "waiting");
  }

  function applyWhenSafe(): void {
    if (reloading) return;
    if (pendingReload) {
      if (inMatch()) {
        deferred = true;
        observeMatch();
      } else if (!deferred && document.visibilityState !== "hidden") {
        reload();
        return;
      }
    }
    renderNotice();
  }

  function observeMatch(): void {
    const root = document.getElementById("root");
    if (!watch && root) {
      watch = new MutationObserver(applyWhenSafe);
      watch.observe(root, { subtree: true, childList: true, attributeFilter: ["data-game-phase"] });
    }
  }

  worker.addEventListener("controllerchange", () => {
    const next = worker.controller;
    if (!next || next === current) return;
    // The initial offline setup takes control without interrupting the page.
    const replaced = current !== null;
    current = next;
    if (!replaced) return;
    pendingReload = next;
    deferred = false;
    applyWhenSafe();
  });
  document.addEventListener("visibilitychange", applyWhenSafe);
  window.addEventListener("focus", applyWhenSafe);

  let pendingNotice: number | undefined;
  return (candidate?: ServiceWorker): void => {
    window.clearTimeout(pendingNotice);
    waiting = candidate;
    restartChosen = false;
    waitingVisible = false;
    renderNotice();
    if (!candidate) return;
    observeMatch();
    // Normally the worker auto-activates; only show an action if it's actually waiting.
    pendingNotice = window.setTimeout(() => {
      if (waiting !== candidate) return;
      waitingVisible = true;
      renderNotice();
    }, 850);
  };
}

export function registerGameWorker(base: string): void {
  showUpdateReturnNotice();
  if (!("serviceWorker" in navigator)) return;
  const worker = navigator.serviceWorker;
  const controlled = worker.controller !== null;
  const waiting = refreshAfterActivation(worker);
  const register = (): void => {
    void worker
      .register(base + "sw.js", { updateViaCache: "none" })
      .then((registration) => {
        watchWaiting(registration, waiting);
        keepBuildFresh(registration, controlled);
      })
      .catch((error: unknown) => {
        console.warn("Offline game setup did not complete.", error);
      });
  };
  if (controlled) {
    register();
    return;
  }
  // Let the first lobby paint before the first download of the offline library.
  const later = (): void => {
    window.setTimeout(register, 2_000);
  };
  if (document.readyState === "complete") later();
  else window.addEventListener("load", later, { once: true });
}
