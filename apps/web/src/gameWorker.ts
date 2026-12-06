/** Keep installed and browser sessions on the latest complete offline build. */
import { createUpdateNotice } from "./gameWorkerNotice";

const updateCheckMs = 120_000;
const activateUpdate = "GOPHER_ACTIVATE_UPDATE";
const matchSelector = '[data-game-phase="aim"], [data-game-phase="reveal"]';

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
  const watch = (): void => {
    const candidate = registration.installing ?? registration.waiting;
    if (!candidate || !registration.active) return;
    const sync = (): void => {
      // A failed install goes redundant, not ready; first-time offline setup stays silent.
      waiting(candidate.state === "installed" ? candidate : undefined);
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
  let needsReload = false;
  let reloading = false;
  let restartChosen = false;
  let waiting: ServiceWorker | undefined;
  let watch: MutationObserver | undefined;

  function reload(): void {
    if (reloading) return;
    reloading = true;
    watch?.disconnect();
    location.reload();
  }

  const notice = createUpdateNotice(() => {
    if (needsReload) reload();
    else if (waiting?.state === "installed") {
      restartChosen = true;
      notice("activating");
      waiting.postMessage(activateUpdate);
    }
  });

  function applyWhenSafe(): void {
    if (!needsReload || reloading || document.visibilityState === "hidden") return;
    if (restartChosen || !document.querySelector(matchSelector)) {
      reload();
      return;
    }
    notice("deferred");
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
    needsReload = true;
    applyWhenSafe();
  });
  document.addEventListener("visibilitychange", applyWhenSafe);
  window.addEventListener("focus", applyWhenSafe);

  let pendingNotice: number | undefined;
  return (candidate?: ServiceWorker): void => {
    window.clearTimeout(pendingNotice);
    waiting = candidate;
    if (needsReload) return;
    if (!candidate) {
      notice();
      return;
    }
    // Normally the worker auto-activates; only show an action if it's actually waiting.
    pendingNotice = window.setTimeout(() => {
      if (waiting === candidate && !needsReload) notice("waiting");
    }, 850);
  };
}

export function registerGameWorker(base: string): void {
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
