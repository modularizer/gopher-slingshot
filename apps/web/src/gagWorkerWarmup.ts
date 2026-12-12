/** Warm optional byte caches only as safe, low-priority work after the shell is running. */
import { canPrepareGag } from "./sponsors/gagBudget";
import { offlineOnly, subscribeOfflinePlay } from "./offlinePlay";
import { deferUpdates, watchUpdateSafety } from "./updateSafety";

interface ConnectionBudget {
  saveData?: boolean;
  effectiveType?: string;
}

export function keepStarterGagsWarm(worker: ServiceWorkerContainer): void {
  const client = navigator as Navigator & {
    deviceMemory?: number;
    connection?: ConnectionBudget;
  };
  if (typeof matchMedia !== "function") return;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let timer: number | undefined;
  let lastWarm = -Infinity;
  let warmedBy: ServiceWorker | null = null;
  function schedule(): void {
    window.clearTimeout(timer);
    const controller = worker.controller;
    if (!controller) return;
    if (
      offlineOnly() ||
      !navigator.onLine ||
      deferUpdates() ||
      !canPrepareGag(client, motion.matches, document.hidden)
    ) {
      controller.postMessage("GOPHER_STOP_GAG_WARMING");
      return;
    }
    if (controller === warmedBy && performance.now() - lastWarm < 120_000) return;
    timer = window.setTimeout(() => {
      lastWarm = performance.now();
      warmedBy = controller;
      const speed = client.connection?.effectiveType;
      controller.postMessage({ type: "GOPHER_WARM_STARTER_GAGS", extras: speed === "4g" });
    }, 3_000);
  }
  watchUpdateSafety(schedule);
  subscribeOfflinePlay(schedule);
  worker.addEventListener("controllerchange", schedule);
  window.addEventListener("online", schedule);
  document.addEventListener("visibilitychange", schedule);
  motion.addEventListener("change", schedule);
  schedule();
}
