/** User-gesture audio unlock, bounded decode cache, and scoped game playback. */
import type { CueId } from "./cueIds";
import { lobbyTracks, nextTrack, quietGapMs } from "./soundtrack";

type Channel = "music" | "effects" | "subtitles";
export type AudioPrefs = Record<Channel, boolean>;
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
const cache = new Map<CueId, Promise<AudioBuffer>>();
const playing = new Set<AudioBufferSourceNode>();
const soundscape = new Set<() => void>();
const captionListeners = new Set<(text: string) => void>();
let captionTimer = 0;
let musicTimer = 0;
let musicSource: AudioBufferSourceNode | undefined;
let musicPlaying = false;
let musicStarting = false;
let musicTicket = 0;
let lobbyCount = 0;
let lastTrack: number | undefined;
let didKickoff = false;

function active(): AudioContext | undefined {
  return typeof document !== "undefined" && !document.hidden && context?.state === "running"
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

function stop(source: AudioBufferSourceNode): void {
  try {
    source.stop();
  } catch {
    // Already ended or interrupted.
  }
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
  if (!prefs.effects || playing.size >= 8) return;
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
      gain.gain.value = options.gain ?? 0.48;
      src.connect(gain).connect(ctx.destination);
      playing.add(src);
      src.onended = () => playing.delete(src);
      src.start();
    })
    .catch(() => undefined);
}

function setCaption(value: string): void {
  window.clearTimeout(captionTimer);
  for (const listener of captionListeners) listener(value);
  if (value)
    captionTimer = window.setTimeout(() => {
      setCaption("");
    }, 1550);
}

export function subscribeCaption(listener: (text: string) => void): () => void {
  captionListeners.add(listener);
  return () => {
    captionListeners.delete(listener);
  };
}

function maybeMusic(delay = 0): void {
  if (!active() || !prefs.music || !lobbyCount || musicPlaying || musicStarting || musicTimer)
    return;
  musicTimer = window.setTimeout(() => {
    musicTimer = 0;
    if (active() && prefs.music && lobbyCount) startMusic();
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
  void load(ctx, track)
    .then((buffer) => {
      if (ticket !== musicTicket || !active() || !prefs.music || !lobbyCount) return;
      lastTrack = i;
      didKickoff = musicPlaying = true;
      const src = ctx.createBufferSource();
      musicSource = src;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gainAt(ctx, gain, 0.26);
      src.buffer = buffer;
      src.connect(gain).connect(ctx.destination);
      src.onended = () => {
        if (musicSource !== src) return;
        musicSource = undefined;
        musicPlaying = false;
        maybeMusic(quietGapMs(Math.random()));
      };
      src.start();
    })
    .catch(() => undefined)
    .finally(() => {
      if (ticket === musicTicket) musicStarting = false;
    });
}

function stopMusic(): void {
  window.clearTimeout(musicTimer);
  musicTimer = 0;
  ++musicTicket;
  const src = musicSource;
  musicSource = undefined;
  musicPlaying = musicStarting = false;
  if (src) stop(src);
}

export function lobbyMusic(): () => void {
  ++lobbyCount;
  maybeMusic(didKickoff ? quietGapMs(Math.random()) : 0);
  return () => {
    if (--lobbyCount === 0) stopMusic();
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
  else audioReady.add(speak);
  return () => {
    cancelled = true;
    audioReady.delete(speak);
  };
}

function notifyAudioReady(): void {
  if (!active()) return;
  maybeMusic(didKickoff ? quietGapMs(Math.random()) : 0);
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

export function installAudio(): () => void {
  function unlock(event: Event): void {
    if (!event.isTrusted || (!prefs.music && !prefs.effects)) return;
    try {
      context ??= new AudioContext();
      resumeAudio(context);
    } catch {
      // Unsupported browsers can still play the game.
    }
  }
  function visibility(): void {
    if (document.hidden) {
      stopMusic();
      stopEffects();
      setCaption("");
    } else if (context) {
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
  if (keyName === "music") {
    if (enabled) maybeMusic();
    else stopMusic();
  }
  if (keyName === "effects" && !enabled) stopEffects();
  if (keyName === "subtitles" && !enabled) setCaption("");
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // The setting still applies in this tab.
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
      gainAt(ctx, loop.gain, volume);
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
          gainAt(ctx, gain, volume);
          source.buffer = buffer;
          source.loop = true;
          source.connect(filter).connect(gain).connect(ctx.destination);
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
