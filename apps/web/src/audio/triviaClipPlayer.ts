/** Schedule a narration buffer on the game's master output, never a separate audio element. */
import { loadAudioFile } from "./audioBuffers";
import { reportAudioStatus } from "./audioStatusEvents";
import { masterMuted } from "./masterMutePreference";
import { audioOutput, stopVoice as stop } from "./soundtrackMix";

/** Fetch on demand, then schedule the clip through the same output used for lobby music. */
export function triviaClipPlayer(
  active: () => AudioContext | undefined,
  narrationReady: Set<() => void>,
) {
  return function playTriviaNarration(
    path: string,
    startsAt: number,
    expiresAt: number,
    fallback: () => void,
    onScheduled?: (endsAt: number) => void,
  ): () => void {
    let disposed = false;
    let source: AudioBufferSourceNode | undefined;
    function begin(): void {
      const ctx = active();
      if (!ctx) return;
      if (narrationReady.delete(begin)) reportAudioStatus();
      void loadAudioFile(ctx, path)
        .then((buffer) => {
          if (disposed || active() !== ctx || Date.now() >= expiresAt) return;
          source = ctx.createBufferSource();
          source.buffer = buffer;
          source.connect(audioOutput(ctx));
          source.onended = () => source?.disconnect();
          const now = Date.now();
          source.start(ctx.currentTime + Math.max(0, startsAt - now) / 1000);
          onScheduled?.(Math.max(now, startsAt) + Math.ceil(buffer.duration * 1000));
        })
        .catch(() => {
          if (!disposed && !masterMuted() && Date.now() < expiresAt) fallback();
        });
    }
    if (typeof AudioContext === "undefined") fallback();
    else if (active()) begin();
    else {
      narrationReady.add(begin);
      reportAudioStatus();
    }
    return () => {
      disposed = true;
      if (narrationReady.delete(begin)) reportAudioStatus();
      if (source) stop(source);
    };
  };
}
