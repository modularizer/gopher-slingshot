/** Exercise navigation's one-shot cue through the playback and mute lifecycle. */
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
  setOutputMuted: vi.fn(),
  stopVoice: mocks.stop,
}));

class Source {
  onended: (() => void) | null = null;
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
  vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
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

describe("navigation Suno interlude", () => {
  it("credits the landing cameo only while it plays, and resumes regular music on unmute", async () => {
    vi.useFakeTimers();
    prepare();
    const { installAudio, lobbyMusic, toggleMasterMute, unlockAudio } = await import("./gameAudio");
    const { sunoCreditPlaying } = await import("./musicCredit");
    const dispose = installAudio();
    const release = lobbyMusic("home");
    unlockAudio();
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.load).toHaveBeenCalledExactlyOnceWith(expect.anything(), "music_loading_suno");
    expect(sunoCreditPlaying()).toBe(true);
    toggleMasterMute();
    expect(sunoCreditPlaying()).toBe(false);
    toggleMasterMute();
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.load).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.stringMatching(/^music_(poppa|turntable)$/),
    );
    expect(sunoCreditPlaying()).toBe(false);
    release();
    dispose();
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
