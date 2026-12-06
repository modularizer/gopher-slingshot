/** Bounded, shared decoding cache for game audio. */
import type { CueId } from "./cueIds";

const cache = new Map<CueId, Promise<AudioBuffer>>();

export function load(ctx: AudioContext, id: CueId): Promise<AudioBuffer> {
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
