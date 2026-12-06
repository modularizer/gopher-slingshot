/** Game ambience that releases its audio when a scene stops sampling. */
import { load } from "./audioBuffers";
import type { CueId } from "./cueIds";
import { audioOutput, effectsBoost, stopVoice as stop } from "./soundtrackMix";

type Loop = { source: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode };

function gainAt(ctx: AudioContext, gain: GainNode, value: number): void {
  gain.gain.setTargetAtTime(value, ctx.currentTime, 0.035);
}

/** A short renewable lease stops wind on paused, out-of-view or lost WebGL canvases. */
export function createSceneBed(
  id: CueId,
  active: () => AudioContext | undefined,
  effectsEnabled: () => boolean,
  soundscape: Set<() => void>,
) {
  let loop: Loop | undefined;
  let pending = false;
  let disposed = false;
  let timer = 0;
  let volume = 0;
  let cutoff = 1500;
  function clear(): void {
    globalThis.clearTimeout(timer);
    volume = 0;
    if (loop) stop(loop.source);
    loop = undefined;
  }
  soundscape.add(clear);
  function sample(level: number, hz: number): void {
    const ctx = active();
    volume = level;
    cutoff = hz;
    if (!ctx || disposed || !effectsEnabled() || level <= 0.002) {
      if (loop && ctx) gainAt(ctx, loop.gain, 0);
      return;
    }
    globalThis.clearTimeout(timer);
    timer = window.setTimeout(clear, 300);
    if (loop) {
      gainAt(ctx, loop.gain, volume * effectsBoost);
      loop.filter.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.08);
    } else if (!pending) {
      pending = true;
      void load(ctx, id)
        .then((buffer) => {
          if (!active() || disposed || !effectsEnabled() || volume <= 0.002) return;
          const source = ctx.createBufferSource();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          filter.type = "lowpass";
          filter.frequency.value = cutoff;
          gain.gain.value = 0;
          gainAt(ctx, gain, volume * effectsBoost);
          source.buffer = buffer;
          source.loop = true;
          source.connect(filter).connect(gain).connect(audioOutput(ctx));
          loop = { source, filter, gain };
          source.start();
        })
        .catch(() => undefined)
        .finally(() => (pending = false));
    }
  }
  return {
    sample,
    dispose(): void {
      disposed = true;
      clear();
      soundscape.delete(clear);
    },
  };
}
