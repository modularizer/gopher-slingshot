/** Browser microphone and playback for 20 ms mono WebCodecs Opus frames; no score-path batching. */
import type { RtchatVoiceMesh } from "./voiceMesh";

const sampleRate = 48_000;
const samples = 960;
const duration = 20_000;
const decoderConfig: AudioDecoderConfig = { codec: "opus", sampleRate, numberOfChannels: 1 };
const encoderConfig: AudioEncoderConfig = { ...decoderConfig, bitrate: 24_000 };

// A silent worklet sink posts exactly 20 ms at a time, and does not echo the mic to the room.
const collector = `
class RtchatVoiceCapture extends AudioWorkletProcessor {
  constructor() { super(); this.frame = new Float32Array(960); this.offset = 0; }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (const value of input) {
      this.frame[this.offset++] = value;
      if (this.offset === 960) {
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.frame = new Float32Array(960); this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor("rtchat-voice-capture-v1", RtchatVoiceCapture);
`;

export class VoiceOpusEncoder {
  private readonly encoder: AudioEncoder;
  private time = 0;

  static async supported(): Promise<boolean> {
    return (
      typeof AudioEncoder !== "undefined" &&
      typeof AudioDecoder !== "undefined" &&
      Boolean((await AudioEncoder.isConfigSupported(encoderConfig)).supported) &&
      Boolean((await AudioDecoder.isConfigSupported(decoderConfig)).supported)
    );
  }

  constructor(
    output: (packet: Uint8Array<ArrayBuffer>) => void,
    onError: (error: unknown) => void,
  ) {
    this.encoder = new AudioEncoder({
      output(chunk) {
        const bytes = new Uint8Array(chunk.byteLength);
        chunk.copyTo(bytes);
        output(bytes);
      },
      error: onError,
    });
    this.encoder.configure(encoderConfig);
  }

  encode(frame: Float32Array<ArrayBuffer>): void {
    if (this.encoder.state !== "configured" || frame.length !== samples) return;
    const timestamp = this.time;
    this.time += duration;
    if (this.encoder.encodeQueueSize >= 2) return;
    const data = new AudioData({
      format: "f32",
      sampleRate,
      numberOfFrames: samples,
      numberOfChannels: 1,
      timestamp,
      data: frame,
    });
    try {
      this.encoder.encode(data);
    } finally {
      data.close();
    }
  }

  close(): void {
    if (this.encoder.state !== "closed") this.encoder.close();
  }
}

type Playback = {
  decoder: AudioDecoder;
  last: number;
  anchor: number;
  start: number;
  lastAt: number;
};
export class BrowserVoiceOutput {
  private readonly streams = new Map<string, Playback>();
  private readonly output: GainNode;
  constructor(
    readonly context: AudioContext,
    private readonly onError: (error: unknown) => void,
    private readonly bufferSeconds = 0.06,
    destination: AudioNode = context.destination,
  ) {
    if (!Number.isFinite(bufferSeconds) || bufferSeconds < 0.02 || bufferSeconds > 0.2)
      throw new RangeError("Voice jitter allowance must be 20–200 ms");
    this.output = context.createGain();
    this.output.gain.value = 0.75;
    this.output.connect(destination);
  }

  setMuted(muted: boolean): void {
    this.output.gain.value = muted ? 0 : 0.75;
  }

  /** Reset decoders when a slot leaves the floor; a later grant can be a new stream. */
  setSpeakers(active: readonly string[]): void {
    for (const [seat, state] of this.streams)
      if (!active.includes(seat)) {
        if (state.decoder.state !== "closed") state.decoder.close();
        this.streams.delete(seat);
      }
  }

  receive(seat: string, opus: Uint8Array<ArrayBuffer>, sequence: number): void {
    if (this.context.state !== "running") return;
    let state = this.streams.get(seat);
    if (state && this.context.currentTime - state.lastAt > 0.4) {
      if (state.decoder.state !== "closed") state.decoder.close();
      this.streams.delete(seat);
      state = undefined;
    }
    if (!state) {
      const decoder = new AudioDecoder({
        output: (audio) => {
          try {
            const current = this.streams.get(seat);
            if (!current || current.decoder !== decoder) return;
            const play = current.start + audio.timestamp / 1_000_000;
            if (play < this.context.currentTime || play > this.context.currentTime + 0.25) return;
            const buffer = this.context.createBuffer(1, audio.numberOfFrames, audio.sampleRate);
            audio.copyTo(buffer.getChannelData(0), {
              planeIndex: 0,
              format: "f32-planar",
            });
            const source = this.context.createBufferSource();
            source.buffer = buffer;
            source.connect(this.output);
            source.start(play);
          } finally {
            audio.close();
          }
        },
        error: this.onError,
      });
      decoder.configure(decoderConfig);
      state = {
        decoder,
        last: sequence - 1,
        anchor: sequence,
        start: this.context.currentTime + this.bufferSeconds,
        lastAt: this.context.currentTime,
      };
      this.streams.set(seat, state);
    }
    const timestamp = (sequence - state.anchor) * duration;
    if (
      sequence <= state.last ||
      state.decoder.state !== "configured" ||
      state.decoder.decodeQueueSize >= 4 ||
      state.start + timestamp / 1_000_000 < this.context.currentTime
    )
      return;
    state.last = sequence;
    state.lastAt = this.context.currentTime;
    state.decoder.decode(new EncodedAudioChunk({ type: "key", timestamp, duration, data: opus }));
  }

  close(): void {
    this.setSpeakers([]);
    this.output.disconnect();
  }
}

/** Call from an explicit user gesture; a provided stream is useful for controlled audio tests. */
const captureModules = new WeakMap<AudioContext, Promise<void>>();

export async function captureVoice(
  mesh: RtchatVoiceMesh,
  context: AudioContext,
  onError: (error: unknown) => void,
  stream?: MediaStream,
): Promise<{ close(): void }> {
  if (
    context.sampleRate !== sampleRate ||
    typeof AudioWorkletNode === "undefined" ||
    !(await VoiceOpusEncoder.supported())
  )
    throw new Error("This browser does not support the required 48 kHz Opus voice pipeline");
  let module = captureModules.get(context);
  if (!module) {
    const url = URL.createObjectURL(new Blob([collector], { type: "application/javascript" }));
    module = context.audioWorklet
      .addModule(url)
      .catch((e: unknown) => {
        captureModules.delete(context);
        throw e;
      })
      .finally(() => {
        URL.revokeObjectURL(url);
      });
    captureModules.set(context, module);
  }
  await module;
  const media =
    stream ??
    (await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    }));
  let source: MediaStreamAudioSourceNode | undefined;
  let input: AudioWorkletNode | undefined;
  let encoder: VoiceOpusEncoder | undefined;
  const close = () => {
    source?.disconnect();
    input?.disconnect();
    input?.port.close();
    encoder?.close();
    if (!stream) for (const track of media.getTracks()) track.stop();
    void mesh.requestSpeak(false).catch(onError);
  };
  try {
    source = context.createMediaStreamSource(media);
    input = new AudioWorkletNode(context, "rtchat-voice-capture-v1", {
      channelCount: 1,
      channelCountMode: "explicit",
    });
    encoder = new VoiceOpusEncoder((opus) => {
      void mesh.sendOpus(opus).catch(onError);
    }, onError);
    input.port.onmessage = (e: MessageEvent<unknown>) => {
      if (mesh.canSpeak && e.data instanceof Float32Array)
        encoder?.encode(e.data as Float32Array<ArrayBuffer>);
    };
    source.connect(input);
    input.connect(context.destination);
    return { close };
  } catch (e) {
    close();
    throw e;
  }
}
