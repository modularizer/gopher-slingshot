/** Scoped entrance audio: scene-timed cues never start late after a mute or gesture. */
import { reportAudioStatus } from "./audioStatusEvents";
import { cueWait, type CueId } from "./cueIds";
import { masterMuted } from "./masterMutePreference";
import { stopVoice } from "./soundtrackMix";

interface Options {
  canPlay: () => boolean;
  enabled: () => boolean;
  waiting: Set<() => void>;
  start: (
    id: CueId,
    gain: number,
    wait: number,
    current: () => boolean,
    offset?: number,
  ) => Promise<AudioBufferSourceNode | undefined>;
}

export function createEntranceCue({ canPlay, enabled, waiting, start }: Options) {
  return (id: CueId, gain: number, offset?: number): (() => void) => {
    let cancelled = false;
    let source: AudioBufferSourceNode | undefined;
    function speak(): void {
      waiting.delete(speak);
      if (enabled())
        void start(
          id,
          gain,
          offset === undefined ? 750 : cueWait(id),
          () => !cancelled,
          offset,
        ).then((voice) => {
          if (cancelled && voice) stopVoice(voice);
          else source = voice;
        });
    }
    if (canPlay()) speak();
    else if (offset === undefined && !masterMuted()) {
      waiting.add(speak);
      reportAudioStatus();
    }
    return () => {
      cancelled = true;
      if (source) stopVoice(source);
      if (waiting.delete(speak)) reportAudioStatus();
    };
  };
}
