/** User-gesture audio unlock, bounded decode cache, and scoped game playback. */
import { load } from "./audioBuffers";
import { createSceneBed } from "./sceneBed";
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
  softenLoopEdges,
  stopVoice as stop,
  type MusicVoice,
} from "./soundtrackMix";
import { createNavigationPlaylist, quietGapMs, sunoCameo, type MusicZone } from "./soundtrack";
import { setSunoCredit } from "./musicCredit";
type Channel = keyof AudioPrefs;
export type AudioPrefs = { music: boolean; effects: boolean; subtitles: boolean };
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
let roundIntro: { begin: () => void; stop: () => void } | undefined;
export const audioStatus = () =>
  currentAudioStatus(prefs.music || prefs.effects, context?.state === "running");
const playing = new Set<AudioBufferSourceNode>();
const soundscape = new Set<() => void>();
let musicTimer = 0;
let musicVoice: MusicVoice | undefined;
let musicStarting = false;
let musicTicket = 0;
const musicLeases = new Map<symbol, MusicZone>();
let zone: MusicZone | undefined;
const navigationPlaylist = createNavigationPlaylist();

/** Hint only when this scene actually has music or an entrance cue waiting to play. */
export function sceneAudioNeedsUnlock(): boolean {
  const needsOutput =
    (prefs.music && (zone !== undefined || roundIntro !== undefined)) ||
    (prefs.effects && audioReady.size > 0);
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
): Promise<AudioBufferSourceNode | undefined> {
  const start = performance.now();
  const current = active();
  if (!current && resuming) await resuming;
  const ctx = current ?? active();
  if (!ctx) return;
  return load(ctx, id)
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
      return src;
    })
    .catch(() => undefined);
}

function maybeMusic(delay = 0): void {
  if (!active() || !prefs.music || !zone || musicVoice || musicStarting || musicTimer || roundIntro)
    return;
  musicTimer = window.setTimeout(() => {
    musicTimer = 0;
    if (active() && prefs.music && zone) startMusic();
  }, delay);
}

function startMusic(): void {
  const ctx = active();
  const currentZone = zone;
  if (!ctx || !currentZone) return;
  const ticket = ++musicTicket;
  const track = navigationPlaylist.next(currentZone, Math.random());
  musicStarting = true;
  let failed = false;
  void load(ctx, track)
    .then((buffer) => {
      if (ticket !== musicTicket || !active() || !prefs.music) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      const looping = currentZone === "home" && track === sunoCameo;
      source.buffer = looping ? softenLoopEdges(ctx, buffer) : buffer;
      source.loop = looping;
      musicEnvelope(ctx, gain, buffer.duration, track, looping);
      musicVoice = { source, gain };
      source.connect(gain).connect(audioOutput(ctx));
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (musicVoice?.source !== source) return;
        musicVoice = undefined;
        setSunoCredit(false);
        maybeMusic(quietGapMs(Math.random()));
      };
      source.start();
      navigationPlaylist.start(track);
      setSunoCredit(track === sunoCameo);
    })
    .catch(() => {
      failed = true;
    })
    .finally(() => {
      if (ticket !== musicTicket) return;
      musicStarting = false;
      if (failed) {
        navigationPlaylist.skip(track);
        maybeMusic(quietGapMs(Math.random()));
      }
    });
}

function stopMusic(): void {
  window.clearTimeout(musicTimer);
  musicTimer = 0;
  ++musicTicket;
  const voice = musicVoice;
  musicVoice = undefined;
  musicStarting = false;
  setSunoCredit(false);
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
  let source: AudioBufferSourceNode | undefined;
  function speak(): void {
    audioReady.delete(speak);
    if (prefs.effects)
      void beginCue(id, { gain }, 750, () => !cancelled).then((voice) => {
        if (cancelled && voice) stop(voice);
        else source = voice;
      });
  }
  if (active()) speak();
  else if (!masterMuted()) {
    audioReady.add(speak);
    reportAudioStatus();
  }
  return () => {
    cancelled = true;
    if (source) stop(source);
    if (audioReady.delete(speak)) reportAudioStatus();
  };
}

/** Play only in the first 7.5 seconds of the actual Round 1 aiming screen. */
export function playRoundIntro(): () => void {
  roundIntro?.stop();
  if (!prefs.music || masterMuted() || document.hidden) return () => {};
  stopMusic();
  const deadline = performance.now() + 7500;
  let started = false;
  let voice: MusicVoice | undefined;
  const expire = window.setTimeout(stopIntro, 7500);

  function stopIntro(): void {
    window.clearTimeout(expire);
    if (roundIntro !== lease) return;
    roundIntro = undefined;
    if (voice) fadeMusic(active(), voice);
    setSunoCredit(false);
    reportAudioStatus();
    maybeMusic();
  }

  function begin(): void {
    const ctx = active();
    if (!ctx || started) return;
    started = true;
    void load(ctx, sunoCameo)
      .then((buffer) => {
        const duration = Math.min(buffer.duration, (deadline - performance.now()) / 1000);
        if (roundIntro !== lease || !active() || duration <= 0) return;
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        voice = { source, gain };
        source.buffer = buffer;
        musicEnvelope(ctx, gain, duration, sunoCameo);
        source.connect(gain).connect(audioOutput(ctx));
        source.onended = () => {
          voice = undefined;
          source.disconnect();
          gain.disconnect();
          stopIntro();
        };
        source.start(0, 0, duration);
        setSunoCredit(true);
      })
      .catch(stopIntro);
  }

  const lease = { begin, stop: stopIntro };
  roundIntro = lease;
  reportAudioStatus();
  begin();
  return stopIntro;
}

function notifyAudioReady(): void {
  reportAudioStatus();
  if (!active()) return;
  maybeMusic();
  roundIntro?.begin();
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
    roundIntro?.stop();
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
      roundIntro?.stop();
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
    roundIntro?.stop();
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
    else {
      roundIntro?.stop();
      stopMusic();
    }
  }
  if (keyName === "effects" && !enabled) stopEffects();
  if (keyName === "subtitles" && !enabled) setCaption("");
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // Storage is optional.
  }
}

export function sceneBed(id: CueId) {
  return createSceneBed(id, active, () => prefs.effects, soundscape);
}
