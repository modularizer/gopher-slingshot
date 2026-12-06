/** The navigation soundtrack fades at both ends and retains a little dynamic variety. */
import { describe, expect, it, vi } from "vitest";
import { effectsBoost, fadeMusic, musicEnvelope } from "./soundtrackMix";

function fakes() {
  const context = { currentTime: 12 } as AudioContext;
  const gain = {
    gain: {
      value: 0.22,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      cancelAndHoldAtTime: vi.fn(),
    },
  };
  const source = { stop: vi.fn() };
  return {
    context,
    gain: gain as unknown as GainNode,
    source: source as unknown as AudioBufferSourceNode,
    parameter: gain.gain,
    stop: source.stop,
  };
}

describe("navigation soundtrack mix", () => {
  it("fades both tracks, gently compensating for the quieter alternate recording", () => {
    const { context, gain, parameter } = fakes();
    musicEnvelope(context, gain, 10, "music_poppa");
    expect(parameter.setValueAtTime).toHaveBeenCalledWith(0, 12);
    expect(parameter.linearRampToValueAtTime.mock.calls).toEqual([
      [0.41, 12.28],
      [0, 22],
    ]);
    parameter.linearRampToValueAtTime.mockClear();
    musicEnvelope(context, gain, 10, "music_turntable");
    expect(parameter.linearRampToValueAtTime.mock.calls).toEqual([
      [0.5, 12.28],
      [0, 22],
    ]);
  });

  it("fades on scene exit but stops immediately when the app is hidden", () => {
    const { context, gain, source, parameter, stop } = fakes();
    fadeMusic(context, { gain, source });
    expect(parameter.cancelAndHoldAtTime).toHaveBeenCalledWith(12);
    expect(parameter.linearRampToValueAtTime).toHaveBeenCalledWith(0, 12.19);
    expect(stop).toHaveBeenCalledWith(12.19);
    fadeMusic(undefined, { gain, source });
    expect(stop).toHaveBeenLastCalledWith();
    expect(20 * Math.log10(effectsBoost)).toBeCloseTo(2, 1);
  });
});
