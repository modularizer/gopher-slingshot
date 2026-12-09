/** The navigation soundtrack fades at both ends and retains a little dynamic variety. */
import { describe, expect, it, vi } from "vitest";
import { effectsBoost, fadeMusic, musicEnvelope, softenLoopEdges } from "./soundtrackMix";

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

  it("ramps a loop in without fading it out after its first pass", () => {
    const { context, gain, parameter } = fakes();
    musicEnvelope(context, gain, 7.5, "music_loading_suno", true);
    expect(parameter.setValueAtTime.mock.calls).toEqual([[0, 12]]);
    expect(parameter.linearRampToValueAtTime.mock.calls).toEqual([[0.41, 12.28]]);
  });

  it("softens the loop seam without altering the original round cue", () => {
    const input = Float32Array.from({ length: 40 }, () => 0.5);
    const output = new Float32Array(input.length);
    const bufferFor = (data: Float32Array<ArrayBuffer>): AudioBuffer => ({
      copyFromChannel: vi.fn(),
      copyToChannel: vi.fn(),
      getChannelData: () => data,
      numberOfChannels: 1,
      length: data.length,
      sampleRate: 1000,
      duration: data.length / 1000,
    });
    const buffer = bufferFor(input);
    const copy = bufferFor(output);
    const createBuffer = vi.fn(() => copy);
    const context = { createBuffer } as unknown as AudioContext;
    expect(softenLoopEdges(context, buffer)).toBe(copy);
    expect(softenLoopEdges(context, buffer)).toBe(copy);
    expect(createBuffer).toHaveBeenCalledOnce();
    expect([output[0], output[19], output[39]]).toEqual([0, 0.5, 0]);
    expect([input[0], input[39]]).toEqual([0.5, 0.5]);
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
