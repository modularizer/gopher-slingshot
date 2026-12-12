/** Shared mix headroom and smooth fades for the intermittent navigation soundtrack. */
import type { CueId } from "./cueIds";
import { masterMuted } from "./masterMutePreference";

export type MusicVoice = { source: AudioBufferSourceNode; gain: GainNode };
export const effectsBoost = 1.26;

let output: DynamicsCompressorNode | undefined;
let masterGain: GainNode | undefined;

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
  masterGain = ctx.createGain();
  masterGain.gain.value = masterMuted() ? 0 : 1;
  output.connect(masterGain).connect(ctx.destination);
  return output;
}

/** Silence the complete mix, including sounds already fading out during a scene change. */
export function setOutputMuted(muted: boolean): void {
  if (!masterGain) return;
  const now = masterGain.context.currentTime;
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.008);
}

export function musicEnvelope(
  ctx: AudioContext,
  gain: GainNode,
  duration: number,
  track: CueId,
  looping = false,
): void {
  const now = ctx.currentTime;
  const fadeIn = Math.min(0.28, duration * 0.3);
  const fadeOut = Math.min(0.42, duration * 0.3);
  // Turntable is deliberately gentler; a small lift compensates for the lower recording level.
  const target = track === "music_profile" ? 0.28 : track === "music_turntable" ? 0.5 : 0.41;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(target, now + fadeIn);
  if (!looping) {
    gain.gain.setValueAtTime(target, now + duration - fadeOut);
    gain.gain.linearRampToValueAtTime(0, now + duration);
  }
}

const softenedLoops = new WeakMap<AudioBuffer, AudioBuffer>();

/** Smooth only the landing loop's cut, leaving the original Round 1 buffer untouched. */
export function softenLoopEdges(ctx: AudioContext, input: AudioBuffer): AudioBuffer {
  const cached = softenedLoops.get(input);
  if (cached) return cached;
  const edge = Math.min(Math.floor(input.sampleRate * 0.025), Math.floor(input.length / 2));
  if (edge < 2) return input;
  const buffer = ctx.createBuffer(input.numberOfChannels, input.length, input.sampleRate);
  for (let channel = 0; channel < input.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    samples.set(input.getChannelData(channel));
    for (let index = 0; index < edge; index++) {
      const fade = index / (edge - 1);
      const tail = samples.length - index - 1;
      samples[index] = (samples[index] ?? 0) * fade;
      samples[tail] = (samples[tail] ?? 0) * fade;
    }
  }
  softenedLoops.set(input, buffer);
  return buffer;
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
