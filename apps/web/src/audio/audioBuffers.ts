/** Bounded, shared decoding cache for game audio. */
import type { CueId } from "./cueIds";

const cache = new Map<string, Promise<AudioBuffer>>();

export function load(ctx: AudioContext, id: CueId): Promise<AudioBuffer> {
  return loadAudioFile(ctx, "audio/v1/" + id + ".mp3");
}

export function loadAudioFile(ctx: AudioContext, path: string): Promise<AudioBuffer> {
  const found = cache.get(path);
  if (found) return found;
  const pending = fetch(import.meta.env.BASE_URL + path)
    .then((res) => {
      if (!res.ok) throw Error("Sound unavailable");
      return res.arrayBuffer();
    })
    .then((data) => ctx.decodeAudioData(data))
    .catch((error: unknown) => {
      cache.delete(path);
      throw error;
    });
  cache.set(path, pending);
  if (cache.size > 36) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return pending;
}
