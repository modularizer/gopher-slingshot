/** Save only the collector's allowlisted, bounded roll-up in this browser. */
import { emptyTelemetryTotals, readTelemetryTotals, type TelemetryTotals } from "./telemetryTotals";

type CollectorStorage = Pick<Storage, "getItem" | "setItem">;
const key = "gopher.telemetry.collector.v1";
const maxBytes = 4096;

export function savedCollectorTotals(storage?: CollectorStorage): TelemetryTotals {
  try {
    const raw = (storage ?? window.localStorage).getItem(key);
    if (raw && raw.length <= maxBytes) return readTelemetryTotals(JSON.parse(raw) as unknown);
  } catch {
    // The public view still works when the browser blocks local storage.
  }
  return emptyTelemetryTotals();
}

export function saveCollectorTotals(totals: TelemetryTotals, storage?: CollectorStorage): void {
  try {
    (storage ?? window.localStorage).setItem(key, JSON.stringify(readTelemetryTotals(totals)));
  } catch {
    // Keep counting in memory when local storage is unavailable.
  }
}
