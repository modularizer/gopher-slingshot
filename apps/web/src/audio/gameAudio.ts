/** User-gesture audio unlock, bounded decode cache, and scoped game playback. */
import { setCaption } from "./gameAudioCaptions";
export { subscribeCaption } from "./gameAudioCaptions";
import { currentAudioStatus, reportAudioStatus } from "./audioStatusEvents";
import type { CueId } from "./cueIds";
import { masterMuted, setMasterMutePreference } from "./masterMutePreference";
import {
  audioOutput,
  effectsBoost,
  fadeMusic,
  musicEnvelope,
  setOutputMuted,
  stopVoice as stop,
  type MusicVoice,
} from "./soundtrackMix";
import { lobbyTracks, nextTrack, quietGapMs, type MusicZone } from "./soundtrack";
type Channel = keyof AudioPrefs;
export type AudioPrefs = { music: boolean; effects: boolean; subtitles: boolean };
type Loop = { source: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode };
const key = "gopher.audio.v1";
const prefs: AudioPrefs = { music: true, effects: true, subtitles: true };
try {
  const saved = JSON.parse(localStorage.getItem(key) ?? "{}") as Partial<AudioPrefs> | null;
  for (const kind of ["music", "effects", "subtitles"] as const)
    if (typeof saved?.[kind] === "boolean") prefs[kind] = saved[kind];
} catch {
  // Storage is optional for sound.
}

let context: AudioContext | undefined;
let resuming: Promise<void> | undefined;
const audioReady = new Set<() => void>();
export const audioStatus = () =>
  currentAudioStatus(prefs.music || prefs.effects, context?.state === "running");
const cache = new Map<CueId, Promise<AudioBuffer>>();
const playing = new Set<AudioBufferSourceNode>();
const soundscape = new Set<() => void>();
let musicTimer = 0;
let musicVoice: MusicVoice | undefined;
let musicStarting = false;
let musicTicket = 0;
const musicLeases = new Map<symbol, MusicZone>();
let zone: MusicZone | undefined;
let lastTrack: number | undefined;

/** Hint only when this scene actually has music or an entrance cue waiting to play. */
export function sceneAudioNeedsUnlock(): boolean {
  const needsOutput = (prefs.music && zone !== undefined) || (prefs.effects && audioReady.size > 0);
  return typeof AudioContext !== "undefined" && needsOutput && audioStatus() === "Tap to enable";
}

function active(): AudioContext | undefined {
  return typeof document !== "undefined" &&
    !document.hidden &&
    !masterMuted() &&
    context?.state === "running"
    ? context
    : undefined;
}

function load(ctx: AudioContext, id: CueId): Promise<AudioBuffer> {
  const found = cache.get(id);
  if (found) return found;
  const pending = fetch(import.meta.env.BASE_URL + "audio/v1/" + id + ".mp3")
    .then((res) => {
      if (!res.ok) throw Error("Sound unavailable");
      return res.arrayBuffer();
    })
    .then((data) => ctx.decodeAudioData(data))
    .catch((error: unknown) => {
      cache.delete(id);
      throw error;
    });
  cache.set(id, pending);
  if (cache.size > 36) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return pending;
}

export function warmAudio(ids: readonly CueId[]): void {
  const ctx = active();
  if (!ctx || !prefs.effects) return;
  void (async () => {
    for (const id of ids) {
      if (!active()) return;
      await load(ctx, id).catch(() => undefined);
    }
  })();
}

function gainAt(ctx: AudioContext, gain: GainNode, value: number): void {
  gain.gain.setTargetAtTime(value, ctx.currentTime, 0.035);
}

function voiceRate(profile?: number): number {
  return profile === undefined ? 1 : 0.89 + ((profile * 7) % 20) * 0.012;
}

export function playCue(
  id: CueId,
  options: { gain?: number; profile?: number; text?: string } = {},
): void {
  if (typeof document === "undefined" || document.hidden) return;
  if (options.text && prefs.subtitles) setCaption(options.text);
  if (masterMuted() || !prefs.effects || playing.size >= 8) return;
  void beginCue(id, options, id === "home_greet" ? 850 : 260);
}

async function beginCue(
  id: CueId,
  options: { gain?: number; profile?: number; text?: string },
  maxDelay: number,
  isCurrent = () => true,
): Promise<void> {
  const start = performance.now();
  const current = active();
  if (!current && resuming) await resuming;
  const ctx = current ?? active();
  if (!ctx) return;
  await load(ctx, id)
    .then((buffer) => {
      if (
        !active() ||
        !prefs.effects ||
        performance.now() - start > maxDelay ||
        !isCurrent() ||
        playing.size >= 8
      )
        return;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = voiceRate(options.profile);
      const gain = ctx.createGain();
      gain.gain.value = Math.min(1, (options.gain ?? 0.48) * effectsBoost);
      src.connect(gain).connect(audioOutput(ctx));
      playing.add(src);
      src.onended = () => playing.delete(src);
      src.start();
    })
    .catch(() => undefined);
}

function maybeMusic(delay = 0): void {
  if (!active() || !prefs.music || !zone || musicVoice || musicStarting || musicTimer) return;
  musicTimer = window.setTimeout(() => {
    musicTimer = 0;
    if (active() && prefs.music && zone) startMusic();
  }, delay);
}

function startMusic(): void {
  const ctx = active();
  if (!ctx) return;
  const ticket = ++musicTicket;
  const i = nextTrack(lastTrack, Math.random());
  const track = lobbyTracks[i];
  if (!track) return;
  musicStarting = true;
  let failed = false;
  void load(ctx, track)
    .then((buffer) => {
      if (ticket !== musicTicket || !active() || !prefs.music || !zone) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      musicVoice = { source, gain };
      source.buffer = buffer;
      musicEnvelope(ctx, gain, buffer.duration, track);
      source.connect(gain).connect(audioOutput(ctx));
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (musicVoice?.source !== source) return;
        musicVoice = undefined;
        maybeMusic(quietGapMs(Math.random()));
      };
      source.start();
      lastTrack = i;
    })
    .catch(() => {
      failed = true;
    })
    .finally(() => {
      if (ticket !== musicTicket) return;
      musicStarting = false;
      if (failed) maybeMusic(quietGapMs(Math.random()));
    });
}

function stopMusic(): void {
  window.clearTimeout(musicTimer);
  musicTimer = 0;
  ++musicTicket;
  const voice = musicVoice;
  musicVoice = undefined;
  musicStarting = false;
  if (voice) fadeMusic(active(), voice);
}

function syncMusicZone(): void {
  const next = [...musicLeases.values()].at(-1);
  if (next === zone) return;
  stopMusic();
  zone = next;
  reportAudioStatus();
  // A new screen starts promptly. Only songs within the same screen take a gap.
  maybeMusic();
}

export function lobbyMusic(next: MusicZone): () => void {
  const lease = Symbol(next);
  musicLeases.set(lease, next);
  syncMusicZone();
  return () => {
    musicLeases.delete(lease);
    syncMusicZone();
  };
}

function stopEffects(): void {
  for (const source of playing) stop(source);
  playing.clear();
  for (const release of soundscape) release();
}

/** An optional entrance cue waits for a real audio unlock, at most once per mount. */
export function entranceCue(id: CueId, gain: number): () => void {
  let cancelled = false;
  function speak(): void {
    audioReady.delete(speak);
    if (prefs.effects) void beginCue(id, { gain }, 750, () => !cancelled);
  }
  if (active()) speak();
  else if (!masterMuted()) {
    audioReady.add(speak);
    reportAudioStatus();
  }
  return () => {
    cancelled = true;
    if (audioReady.delete(speak)) reportAudioStatus();
  };
}

function notifyAudioReady(): void {
  reportAudioStatus();
  if (!active()) return;
  maybeMusic();
  for (const ready of audioReady) ready();
}

function resumeAudio(ctx: AudioContext): void {
  if (ctx.state === "running") {
    notifyAudioReady();
    return;
  }
  resuming ??= ctx
    .resume()
    .then(notifyAudioReady)
    .catch(() => undefined)
    .finally(() => {
      resuming = undefined;
    });
}

export function unlockAudio(): void {
  if (masterMuted() || (!prefs.music && !prefs.effects)) return;
  try {
    if (!context) {
      context = new AudioContext();
      context.onstatechange = reportAudioStatus;
    }
    resumeAudio(context);
  } catch {
    // Unsupported browsers can still play the game.
  }
}

/** Called from the local player's gesture, so unmuting can also unlock playback. */
export function toggleMasterMute(): void {
  const muted = !masterMuted();
  setMasterMutePreference(muted);
  setOutputMuted(muted);
  if (muted) {
    stopMusic();
    stopEffects();
  } else unlockAudio();
  reportAudioStatus();
}

export function installAudio(): () => void {
  function unlock(event: Event): void {
    // The scene control chooses between enabling audio and muting it. Let its click
    // handle the gesture so a capture-phase unlock cannot turn that same click into mute.
    if (event.target instanceof Element && event.target.closest("[data-scene-audio-toggle]"))
      return;
    if (event.isTrusted) unlockAudio();
  }
  function visibility(): void {
    if (document.hidden) {
      stopMusic();
      stopEffects();
      setCaption("");
    } else if (context && !masterMuted()) {
      resumeAudio(context);
    }
  }
  window.addEventListener("pointerup", unlock, true);
  window.addEventListener("keydown", unlock, true);
  document.addEventListener("visibilitychange", visibility);
  return () => {
    window.removeEventListener("pointerup", unlock, true);
    window.removeEventListener("keydown", unlock, true);
    document.removeEventListener("visibilitychange", visibility);
    stopMusic();
    stopEffects();
  };
}

export function audioPrefs(): AudioPrefs {
  return { ...prefs };
}

export function setAudioPref(keyName: Channel, enabled: boolean): void {
  prefs[keyName] = enabled;
  reportAudioStatus();
  if (keyName === "music") {
    if (enabled) maybeMusic();
    else stopMusic();
  }
  if (keyName === "effects" && !enabled) stopEffects();
  if (keyName === "subtitles" && !enabled) setCaption("");
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // Storage is optional.
  }
}

/** A short renewable lease stops wind on paused, out-of-view or lost WebGL canvases. */
export function sceneBed(id: CueId) {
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
    if (!ctx || disposed || !prefs.effects || level <= 0.002) {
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
          if (!active() || disposed || !prefs.effects || volume <= 0.002) return;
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
