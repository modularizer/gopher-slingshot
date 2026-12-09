/** Regression tests for the nonrepeating lobby program and timed replay edges. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { playCue } from "./gameAudio";
import { impactCue, rescueCue, soundTimeline } from "./replaySound";
import {
  createNavigationPlaylist,
  lobbyTracks,
  nextTrack,
  quietGapMs,
  sunoCameo,
} from "./soundtrack";

vi.mock("./gameAudio", () => ({ playCue: vi.fn() }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("lobby soundtrack", () => {
  it("picks either track first, then never immediately repeats", () => {
    expect(lobbyTracks[nextTrack(undefined, 0)]).toBe("music_poppa");
    expect(lobbyTracks[nextTrack(undefined, 0.99)]).toBe("music_turntable");
    expect(nextTrack(1, 0.99)).toBe(0);
    expect(nextTrack(0, 0)).toBe(1);
  });
  it("keeps selecting the landing loop after mute or navigation", () => {
    const mix = createNavigationPlaylist();
    expect(mix.next("home", 0)).toBe(sunoCameo);
    mix.start(sunoCameo);
    expect(mix.next("home", 0)).toBe(sunoCameo);
    mix.start("music_poppa");
    expect(mix.next("lobby", 0)).toBe("music_turntable");
    expect(mix.next("home", 0)).toBe(sunoCameo);
  });

  it("never adds Suno to the lobby and recovers from a missing cameo", () => {
    const mix = createNavigationPlaylist();
    expect(mix.next("lobby", 0)).toBe("music_poppa");
    expect(mix.next("home", 0)).toBe(sunoCameo);
    mix.skip(sunoCameo);
    expect(mix.next("home", 0)).toBe("music_poppa");
  });

  it("leaves 8–16 seconds of silence after a song ends", () => {
    expect(quietGapMs(0)).toBe(8_000);
    expect(quietGapMs(0.999)).toBeLessThan(16_000);
  });
});

describe("timed playback", () => {
  it("fires a cue exactly once on the narrated edge per replay", () => {
    vi.stubGlobal("document", { hidden: false });
    const clock = soundTimeline();
    function frame(t: number) {
      if (clock.step(t)) clock.at(0.15, "weightless_bell");
    }
    [0, 0.1, 0.16, 0.16, 0.08, 0.17].forEach(frame);
    expect(playCue).toHaveBeenCalledOnce();
  });
  it("never catches up one-shots while hidden or after a long jump", () => {
    const view = { hidden: true };
    vi.stubGlobal("document", view);
    const clock = soundTimeline();
    expect(clock.step(0.1)).toBe(false);
    view.hidden = false;
    expect(clock.step(5)).toBe(false);
    if (clock.step(5.04)) clock.at(0.05, "sea_hit");
    expect(playCue).not.toHaveBeenCalled();
  });
  it("selects landing and pickup matching the landing terrain", () => {
    expect(impactCue("ocean", true)).toBe("sea_hit");
    expect(impactCue(undefined, true)).toBe("urban_hit");
    expect(rescueCue("ocean")).toBe("rescue_helicopter");
    expect(rescueCue(undefined)).toBeUndefined();
  });
});
