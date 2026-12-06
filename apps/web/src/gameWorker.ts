/** Keep installed and browser sessions on the latest complete offline build. */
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
  if (controlled) check();
}

export function registerGameWorker(base: string): void {
  if (!("serviceWorker" in navigator)) return;
  const worker = navigator.serviceWorker;
  const controlled = worker.controller !== null;
  let hasBeenControlled = controlled;
  let reloading = false;
  worker.addEventListener("controllerchange", () => {
    // The initial offline setup takes control without interrupting the page.
    if (!hasBeenControlled) {
      hasBeenControlled = true;
      return;
    }
    if (reloading) return;
    reloading = true;
    location.reload();
  });
  const register = (): void => {
    void worker
      .register(base + "sw.js", { updateViaCache: "none" })
      .then((registration) => {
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
