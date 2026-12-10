/** Local speaking detection and playback. Never record or transmit audio here. */
interface VoiceInput {
  track: MediaStreamTrack;
  source: MediaStreamAudioSourceNode;
  analyser: AnalyserNode;
  gain: GainNode;
  samples: Float32Array<ArrayBuffer>;
  activeUntil: number;
}

export class VoicePlayback {
  private readonly inputs = new Map<string, VoiceInput>();

  constructor(private readonly context: AudioContext) {}

  add(id: string, track: MediaStreamTrack, silent: boolean): void {
    this.remove(id);
    const source = this.context.createMediaStreamSource(new MediaStream([track]));
    const analyser = this.context.createAnalyser();
    analyser.fftSize = 512;
    const gain = this.context.createGain();
    gain.gain.value = silent ? 0 : 1;
    source.connect(analyser).connect(gain).connect(this.context.destination);
    this.inputs.set(id, {
      track,
      source,
      analyser,
      gain,
      samples: new Float32Array(512),
      activeUntil: 0,
    });
  }

  remove(id: string): void {
    const previous = this.inputs.get(id);
    if (!previous) return;
    previous.source.disconnect();
    previous.analyser.disconnect();
    previous.gain.disconnect();
    this.inputs.delete(id);
  }

  silence(id: string, silent: boolean): void {
    const input = this.inputs.get(id);
    if (input) input.gain.gain.value = silent ? 0 : 1;
  }

  speaking(now: number): Set<string> {
    const speaking = new Set<string>();
    for (const [id, input] of this.inputs) {
      if (input.track.muted || !input.track.enabled || input.track.readyState === "ended") continue;
      input.analyser.getFloatTimeDomainData(input.samples);
      const energy = input.samples.reduce((sum, sample) => sum + sample * sample, 0);
      if (energy / input.samples.length > 0.0003) input.activeUntil = now + 250;
      if (input.activeUntil > now) speaking.add(id);
    }
    return speaking;
  }

  close(): void {
    for (const id of this.inputs.keys()) this.remove(id);
  }
}
