/** Exercise navigation's loop through the playback and mute lifecycle. */
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  load: vi.fn(() => Promise.resolve({ duration: 7.5 })),
  stop: vi.fn(),
}));

vi.mock("./audioBuffers", () => ({ load: mocks.load }));
vi.mock("./soundtrackMix", () => ({
  audioOutput: () => ({}),
  effectsBoost: 1,
  fadeMusic: mocks.stop,
  musicEnvelope: vi.fn(),
  softenLoopEdges: (_ctx: unknown, buffer: unknown) => buffer,
  setOutputMuted: vi.fn(),
  stopVoice: mocks.stop,
}));

class Source {
  onended: (() => void) | null = null;
  loop = false;
  connect(): this {
    return this;
  }
  disconnect(): void {}
  start = vi.fn();
}

function prepare() {
  const sources: Source[] = [];
  const document = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal("document", document);
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      setTimeout,
      clearTimeout,
      matchMedia: () => ({ matches: false }),
    }),
  );
  vi.stubGlobal(
    "AudioContext",
    class {
      state = "running";
      createGain() {
        return { disconnect: vi.fn() };
      }
      createBufferSource() {
        const source = new Source();
        sources.push(source);
        return source;
      }
    },
  );
  return { sources, document };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.clearAllMocks();
});

describe("navigation Suno loop", () => {
  it("loops only on landing, resumes on unmute, then stops on navigation", async () => {
    vi.useFakeTimers();
    const { sources } = prepare();
    const { installAudio, lobbyMusic, toggleMasterMute, unlockAudio } = await import("./gameAudio");
    const { sunoCreditPlaying } = await import("./musicCredit");
    const dispose = installAudio();
    const release = lobbyMusic("home");
    unlockAudio();
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.load).toHaveBeenCalledExactlyOnceWith(expect.anything(), "music_loading_suno");
    expect(sunoCreditPlaying()).toBe(true);
    expect(sources[0]?.loop).toBe(true);
    await vi.advanceTimersByTimeAsync(16_000);
    expect(mocks.load).toHaveBeenCalledOnce();
    toggleMasterMute();
    expect(sunoCreditPlaying()).toBe(false);
    toggleMasterMute();
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.load).toHaveBeenLastCalledWith(expect.anything(), "music_loading_suno");
    expect(sources[1]?.loop).toBe(true);
    expect(sunoCreditPlaying()).toBe(true);
    release();
    const releaseLobby = lobbyMusic("lobby");
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.load).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.stringMatching(/^music_(poppa|turntable)$/),
    );
    expect(sunoCreditPlaying()).toBe(false);
    expect(sources[2]?.loop).toBe(false);
    releaseLobby();
    dispose();
  });

  it("tries the installed app's soundtrack before a gesture when sound is permitted", async () => {
    vi.useFakeTimers();
    const { sources } = prepare();
    Object.assign(window, { matchMedia: () => ({ matches: true }) });
    const { lobbyMusic } = await import("./gameAudio");
    const release = lobbyMusic("home");
    await vi.advanceTimersByTimeAsync(0);
    expect(sources[0]?.loop).toBe(true);
    expect(mocks.load).toHaveBeenCalledOnce();
    release();
  });

  it("leaves an installed app silent if the user muted it", async () => {
    vi.useFakeTimers();
    const { sources } = prepare();
    Object.assign(window, { matchMedia: () => ({ matches: true }) });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => (key === "gopher.audio.muted" ? "true" : null),
    });
    const { lobbyMusic, unlockAudio } = await import("./gameAudio");
    const release = lobbyMusic("home");
    unlockAudio();
    await vi.advanceTimersByTimeAsync(0);
    expect(sources).toEqual([]);
    expect(mocks.load).not.toHaveBeenCalled();
    release();
  });

  it("leaves Suno out of the lobby after both original tracks have played", async () => {
    vi.useFakeTimers();
    const { sources } = prepare();
    const { installAudio, lobbyMusic, unlockAudio } = await import("./gameAudio");
    const { sunoCreditPlaying } = await import("./musicCredit");
    const dispose = installAudio();
    const release = lobbyMusic("lobby");
    unlockAudio();
    await vi.advanceTimersByTimeAsync(0);
    sources[0]?.onended?.();
    await vi.advanceTimersByTimeAsync(16_000);
    sources[1]?.onended?.();
    await vi.advanceTimersByTimeAsync(16_000);
    expect(mocks.load.mock.calls).toHaveLength(3);
    expect(mocks.load).not.toHaveBeenCalledWith(expect.anything(), "music_loading_suno");
    expect(sunoCreditPlaying()).toBe(false);
    release();
    dispose();
  });

  it("starts the round cue immediately and ends even if the audio file does not", async () => {
    vi.useFakeTimers();
    const { sources } = prepare();
    const { installAudio, playRoundIntro, unlockAudio } = await import("./gameAudio");
    const { sunoCreditPlaying } = await import("./musicCredit");
    const dispose = installAudio();
    unlockAudio();
    playRoundIntro();
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.load).toHaveBeenCalledExactlyOnceWith(expect.anything(), "music_loading_suno");
    expect(sources[0]?.start).toHaveBeenCalledWith(0, 0, 7.5);
    expect(sources[0]?.loop).toBe(false);
    expect(sunoCreditPlaying()).toBe(true);
    await vi.advanceTimersByTimeAsync(7500);
    expect(sunoCreditPlaying()).toBe(false);
    expect(mocks.stop).toHaveBeenCalledOnce();
    dispose();
  });

  it("stops an active cameo when the app is hidden", async () => {
    vi.useFakeTimers();
    const { document } = prepare();
    const { installAudio, lobbyMusic, unlockAudio } = await import("./gameAudio");
    const { sunoCreditPlaying } = await import("./musicCredit");
    const dispose = installAudio();
    const release = lobbyMusic("home");
    unlockAudio();
    await vi.advanceTimersByTimeAsync(0);
    expect(sunoCreditPlaying()).toBe(true);
    document.hidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(sunoCreditPlaying()).toBe(false);
    expect(mocks.stop).toHaveBeenCalled();
    release();
    dispose();
  });
});

describe("profile album", () => {
  it("leases a looping soundtrack, never resets it for another profile view, and restores lobby", async () => {
    vi.useFakeTimers();
    const { sources } = prepare();
    const { lobbyMusic, setAudioPref, unlockAudio } = await import("./gameAudio");
    unlockAudio();
    const lobby = lobbyMusic("lobby");
    await vi.advanceTimersByTimeAsync(0);
    expect(sources[0]?.loop).toBe(false);
    const profile = lobbyMusic("profile");
    expect(mocks.stop).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(199);
    expect(sources).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(mocks.load).toHaveBeenLastCalledWith(expect.anything(), "music_profile");
    expect(sources[1]?.loop).toBe(true);
    const league = lobbyMusic("profile");
    await vi.advanceTimersByTimeAsync(16_000);
    expect(sources).toHaveLength(2);
    league();
    expect(mocks.stop).toHaveBeenCalledOnce();
    setAudioPref("music", false);
    await vi.advanceTimersByTimeAsync(16_000);
    expect(sources).toHaveLength(2);
    setAudioPref("music", true);
    await vi.advanceTimersByTimeAsync(200);
    expect(sources[2]?.loop).toBe(true);
    profile();
    await vi.advanceTimersByTimeAsync(200);
    expect(sources[3]?.loop).toBe(false);
    lobby();
  });

  it("uses existing effects settings and refuses to load profile sounds outside its lease", async () => {
    vi.useFakeTimers();
    prepare();
    const { lobbyMusic, playCue, setAudioPref, unlockAudio } = await import("./gameAudio");
    unlockAudio();
    playCue("profile_tab");
    expect(mocks.load).not.toHaveBeenCalled();
    const profile = lobbyMusic("profile");
    playCue("profile_tab");
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.load).toHaveBeenCalledWith(expect.anything(), "profile_tab");
    mocks.load.mockClear();
    setAudioPref("effects", false);
    playCue("profile_equip");
    expect(mocks.load).not.toHaveBeenCalled();
    profile();
  });
});
