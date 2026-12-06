/** The speaker control stores only its own bit and keeps the channel mix intact. */
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("master mute preference", () => {
  it("notifies subscribers, persists its state and restores the preserved mix on unmute", async () => {
    const mix = { music: true, effects: false, subtitles: true };
    const stored = new Map([["gopher.audio.v1", JSON.stringify(mix)]]);
    vi.stubGlobal("localStorage", {
      getItem: (name: string) => stored.get(name) ?? null,
      setItem: (name: string, value: string) => stored.set(name, value),
    });
    const { masterMuted, subscribeMasterMute, setMasterMutePreference } =
      await import("./masterMutePreference");
    const update = vi.fn();
    const unsubscribe = subscribeMasterMute(update);
    expect(masterMuted()).toBe(false);
    setMasterMutePreference(true);
    setMasterMutePreference(true);
    expect(update).toHaveBeenCalledTimes(1);
    expect(stored.get("gopher.audio.muted")).toBe("true");
    unsubscribe();

    vi.resetModules();
    const next = await import("./masterMutePreference");
    expect(next.masterMuted()).toBe(true);
    next.setMasterMutePreference(false);
    expect(next.masterMuted()).toBe(false);
    expect(stored.get("gopher.audio.muted")).toBe("false");
    expect(stored.get("gopher.audio.v1")).toBe(JSON.stringify(mix));
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("can still mute the current tab if storage is not available", async () => {
    vi.stubGlobal("localStorage", undefined);
    const { masterMuted, setMasterMutePreference } = await import("./masterMutePreference");
    setMasterMutePreference(true);
    expect(masterMuted()).toBe(true);
  });
});
