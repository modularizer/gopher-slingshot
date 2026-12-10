/** A pending autoplay request must never swallow the first genuine input. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { audioResumer, installedPlayback } from "./audioActivation";

afterEach(() => vi.unstubAllGlobals());

describe("browser audio activation", () => {
  it("lets a real gesture retry an autoplay resume that is still pending", async () => {
    const ready = vi.fn();
    const resume = vi
      .fn<() => Promise<void>>()
      .mockImplementationOnce(() => new Promise<void>(() => undefined))
      .mockResolvedValueOnce(undefined);
    const context = { state: "suspended", resume } as unknown as AudioContext;
    const start = audioResumer(ready);
    start(context);
    start(context);
    expect(resume).toHaveBeenCalledTimes(1);
    expect(ready).not.toHaveBeenCalled();
    start(context, true);
    await Promise.resolve();
    expect(resume).toHaveBeenCalledTimes(2);
    expect(ready).toHaveBeenCalledOnce();
  });

  it("only recognizes installed display modes or iOS standalone", () => {
    const matches = (active: string) => (query: string) => ({ matches: active === query });
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("window", { matchMedia: matches("(display-mode: browser)") });
    expect(installedPlayback()).toBe(false);
    vi.stubGlobal("window", { matchMedia: matches("(display-mode: standalone)") });
    expect(installedPlayback()).toBe(true);
    vi.stubGlobal("window", { matchMedia: matches("(display-mode: browser)") });
    vi.stubGlobal("navigator", { standalone: true });
    expect(installedPlayback()).toBe(true);
  });
});
