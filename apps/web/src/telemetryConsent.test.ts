/** Check that a fresh browser contributes, but a saved opt-out survives reopening. */
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("anonymous gameplay count preference", () => {
  it("starts on and persists a choice to disable it", async () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
    const original = await import("./telemetryConsent");
    expect(original.telemetryEnabled()).toBe(true);
    original.setTelemetryConsent(false);
    expect(original.telemetryEnabled()).toBe(false);
    vi.resetModules();
    const reopened = await import("./telemetryConsent");
    expect(reopened.telemetryEnabled()).toBe(false);
    reopened.setTelemetryConsent(true);
    expect(reopened.telemetryEnabled()).toBe(true);
  });

  it("does not enable reporting blindly when preference storage is unavailable", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("Unavailable");
      },
    });
    expect((await import("./telemetryConsent")).telemetryEnabled()).toBe(false);
  });
});
