/** Shared mix headroom and smooth fades for the intermittent navigation soundtrack. */
import type { CueId } from "./cueIds";

export type MusicVoice = { source: AudioBufferSourceNode; gain: GainNode };
export const effectsBoost = 1.26;

let output: DynamicsCompressorNode | undefined;

export function audioOutput(ctx: AudioContext): DynamicsCompressorNode {
  if (output) return output;
  const compressor = ctx.createDynamicsCompressor();
  // Keep a stack of simultaneous cues comfortably below digital full scale.
  compressor.threshold.value = -11;
  compressor.knee.value = 5;
  compressor.ratio.value = 10;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.16;
  output = compressor;
  output.connect(ctx.destination);
  return output;
}

export function musicEnvelope(
  ctx: AudioContext,
  gain: GainNode,
  duration: number,
  track: CueId,
): void {
  const now = ctx.currentTime;
  const fadeIn = Math.min(0.28, duration * 0.3);
  const fadeOut = Math.min(0.42, duration * 0.3);
  // Turntable is deliberately gentler; a small lift compensates for the lower recording level.
  const target = track === "music_turntable" ? 0.5 : 0.41;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(target, now + fadeIn);
  gain.gain.setValueAtTime(target, now + duration - fadeOut);
  gain.gain.linearRampToValueAtTime(0, now + duration);
}

export function stopVoice(source: AudioBufferSourceNode, at?: number): void {
  try {
    if (at === undefined) source.stop();
    else source.stop(at);
  } catch {
    // The source may already have ended or been interrupted.
  }
}

export function fadeMusic(ctx: AudioContext | undefined, { source, gain }: MusicVoice): void {
  if (!ctx) {
    stopVoice(source);
    return;
  }
  const now = ctx.currentTime;
  const end = now + 0.19;
  if (typeof gain.gain.cancelAndHoldAtTime === "function") gain.gain.cancelAndHoldAtTime(now);
  else {
    const level = gain.gain.value;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(level, now);
  }
  gain.gain.linearRampToValueAtTime(0, end);
  stopVoice(source, end);
}
