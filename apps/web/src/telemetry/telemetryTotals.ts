/** Keep bounded totals only. Unknown keys and all raw packet data are discarded. */
import { telemetryKeys, type TelemetryKey } from "./telemetryEvents";

export type TelemetryTotals = Record<TelemetryKey, number>;
export const maxTelemetryCount = 1_000_000_000;

function fill(count: (key: TelemetryKey) => number): TelemetryTotals {
  return Object.fromEntries(telemetryKeys.map((key) => [key, count(key)])) as TelemetryTotals;
}

export function emptyTelemetryTotals(): TelemetryTotals {
  return fill(() => 0);
}

function safeCount(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? Math.min(value, maxTelemetryCount)
    : 0;
}

/** Copy only known finite, nonnegative integer values from a saved aggregate. */
export function readTelemetryTotals(input: unknown): TelemetryTotals {
  if (typeof input !== "object" || input === null || Array.isArray(input))
    return emptyTelemetryTotals();
  const source = input as Record<string, unknown>;
  return fill((key) => (Object.hasOwn(source, key) ? safeCount(source[key]) : 0));
}

export function addTelemetryCount(previous: TelemetryTotals, key: TelemetryKey): TelemetryTotals {
  const count = safeCount(previous[key]);
  return count >= maxTelemetryCount ? previous : { ...previous, [key]: count + 1 };
}
