/** Default and effective update policy across online/offline mode transitions. */
import { afterEach, describe, expect, it, vi } from "vitest";

async function loadPolicy(saved: string | null = null) {
  vi.resetModules();
  const storage = {
    getItem: vi.fn(() => saved),
    setItem: vi.fn(),
  };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("caches", undefined);
  return import("./offlinePlay");
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("offline options", () => {
  it("starts online with updates allowed and only allows pausing them while offline", async () => {
    const policy = await loadPolicy();
    expect(policy.offlineOnly()).toBe(false);
    expect(policy.gameUpdatesAllowed()).toBe(true);
    policy.changeOfflinePlay({ allowUpdates: false });
    policy.changeOfflinePlay({ offline: true });
    expect(policy.gameUpdatesAllowed()).toBe(true);

    policy.changeOfflinePlay({ allowUpdates: false });
    expect(policy.gameUpdatesAllowed()).toBe(false);
    policy.changeOfflinePlay({ offline: false });
    expect(policy.gameUpdatesAllowed()).toBe(true);
  });

  it("keeps a saved offline pause but never applies it to online play", async () => {
    const policy = await loadPolicy('{"offline":false,"allowUpdates":false}');
    expect(policy.gameUpdatesAllowed()).toBe(true);
    policy.changeOfflinePlay({ offline: true });
    expect(policy.gameUpdatesAllowed()).toBe(false);
  });
});
