/** A local opt-in session. The microphone is requested separately and off by default. */
import { markPlayedMilestone, playedMilestone } from "../playerProgress/playedMilestones";
import { VoiceLink } from "./voiceLink";
import { VoicePlayback } from "./voicePlayback";
import type { VoicePort } from "./voicePort";
import { voiceToken, type VoiceSignal } from "./voiceWire";

export type VoiceMic = "muted" | "requesting" | "live";
export interface VoiceSnapshot {
  mic: VoiceMic;
  joined: ReadonlySet<string>;
  speaking: ReadonlySet<string>;
  silenced: ReadonlySet<string>;
  error?: string | undefined;
}
type Remote = { token: string; heardAt: number; link?: VoiceLink };

export class VoiceSession {
  private readonly token = voiceToken();
  private readonly context: AudioContext;
  private readonly playback: VoicePlayback;
  private readonly peers = new Map<string, Remote>();
  private roster = new Set<string>();
  private silenced = new Set<string>();
  private speaking = new Set<string>();
  private stream: MediaStream | undefined;
  private mic: VoiceMic = "muted";
  private error: string | undefined;
  private closed = false;
  private quiet = false;
  private capture = 0;
  private earnedVoice = playedMilestone("voice");
  private readonly announceInterval: number;
  private readonly meter: number;

  constructor(
    private readonly port: VoicePort,
    private readonly self: string,
    private readonly onChange: (snapshot: VoiceSnapshot) => void,
  ) {
    this.context = new AudioContext();
    this.playback = new VoicePlayback(this.context);
    void this.context.resume().catch(() => undefined);
    this.port.receivers.add(this.receive);
    this.announceInterval = window.setInterval(() => {
      this.heartbeat();
    }, 3_000);
    this.meter = window.setInterval(() => {
      this.sample();
    }, 100);
  }

  private report(): void {
    if (this.closed) return;
    this.onChange({
      mic: this.mic,
      joined: new Set([this.self, ...this.peers.keys()]),
      silenced: new Set(this.silenced),
      speaking: this.speaking,
      error: this.error,
    });
  }

  private sample(): void {
    if (this.quiet) return;
    const next = this.playback.speaking(Date.now());
    this.checkVoiceMilestone(next);
    if (next.size === this.speaking.size && [...next].every((id) => this.speaking.has(id))) return;
    this.speaking = next;
    this.report();
  }

  private checkVoiceMilestone(active: Set<string>): void {
    if (this.earnedVoice || this.context.state !== "running" || !active.size) return;
    const speaking = active.has(this.self) && this.mic === "live";
    const used = [...this.peers].some(
      ([id, peer]) =>
        peer.link?.pc.connectionState === "connected" &&
        (speaking || (active.has(id) && !this.silenced.has(id))),
    );
    if (!used) return;
    this.earnedVoice = true;
    markPlayedMilestone("voice");
  }

  setRoster(ids: readonly string[]): void {
    const next = new Set(ids.filter((id) => id !== this.self && /^[a-z0-9]{12}$/u.test(id)));
    if (next.size === this.roster.size && [...next].every((id) => this.roster.has(id))) return;
    for (const id of this.roster) if (!next.has(id)) this.depart(id);
    this.roster = next;
    this.heartbeat();
    this.report();
  }

  private presence(id: string, kind: "join" | "leave"): void {
    this.port.send(id, { kind, from: this.token });
  }

  private heartbeat(): void {
    const now = Date.now();
    for (const [id, remote] of this.peers) {
      if (now - remote.heardAt > 10_000) this.depart(id);
    }
    for (const id of this.roster) this.presence(id, "join");
  }

  private depart(id: string): void {
    const remote = this.peers.get(id);
    if (!remote) return;
    remote.link?.close();
    this.playback.remove(id);
    this.peers.delete(id);
    this.report();
  }

  private makeLink(id: string, remote: Remote, call: string): VoiceLink | undefined {
    remote.link?.close();
    this.playback.remove(id);
    try {
      const link = new VoiceLink(
        this.port,
        id,
        this.token,
        remote.token,
        call,
        this.stream?.getAudioTracks()[0] ?? null,
        (track) => {
          if (!this.closed && this.peers.get(id)?.link === link)
            this.playback.add(id, track, this.quiet || this.silenced.has(id));
        },
      );
      remote.link = link;
      return link;
    } catch {
      this.error = "Couldn’t establish a voice connection.";
      this.report();
      return undefined;
    }
  }

  private tryOffer(id: string, remote: Remote): void {
    if (this.self > id || (remote.link && !remote.link.stale)) return;
    const link = this.makeLink(id, remote, voiceToken());
    void link?.offer().catch(() => {
      link.close();
    });
  }

  private receive = (id: string, signal: VoiceSignal): void => {
    if (this.closed || !this.roster.has(id)) return;
    if (signal.kind === "join") {
      this.peerJoined(id, signal.from);
      return;
    }
    const remote = this.peers.get(id);
    if (!remote || remote.token !== signal.from) return;
    if (signal.kind === "leave") {
      this.depart(id);
      return;
    }
    if (!("to" in signal) || signal.to !== this.token) return;
    this.receiveMedia(id, remote, signal);
  };

  private receiveMedia(
    id: string,
    remote: Remote,
    signal: Extract<VoiceSignal, { to: string }>,
  ): void {
    if (signal.kind === "offer") this.receiveOffer(id, remote, signal);
    else if (remote.link?.id === signal.call) {
      const link = remote.link;
      void link.receive(signal).catch(() => {
        link.close();
      });
    }
  }

  private peerJoined(id: string, token: string): void {
    let remote = this.peers.get(id);
    const now = Date.now();
    if (remote?.token !== token) {
      this.depart(id);
      remote = { token, heardAt: now };
      this.peers.set(id, remote);
      this.presence(id, "join");
      this.report();
    } else remote.heardAt = now;
    this.tryOffer(id, remote);
  }

  private receiveOffer(
    id: string,
    remote: Remote,
    signal: Extract<VoiceSignal, { sdp: string }>,
  ): void {
    if (this.self < id || remote.link?.id === signal.call) return;
    const link = this.makeLink(id, remote, signal.call);
    void link?.receive(signal).catch(() => {
      link.close();
    });
  }

  private stopMic(): void {
    this.capture++;
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = undefined;
    this.playback.remove(this.self);
    for (const peer of this.peers.values()) peer.link?.setMic(null);
    this.mic = "muted";
    this.report();
  }

  private currentCapture(request: number): boolean {
    return !this.closed && request === this.capture;
  }

  private acceptMic(stream: MediaStream, request: number): void {
    const track = stream.getAudioTracks()[0];
    if (!this.currentCapture(request) || !track) {
      for (const item of stream.getTracks()) item.stop();
      if (!track && this.currentCapture(request)) throw new Error("No microphone track");
      return;
    }
    this.stream = stream;
    track.enabled = !this.quiet;
    track.onended = () => {
      this.stopMic();
    };
    for (const peer of this.peers.values()) peer.link?.setMic(track);
    this.playback.add(this.self, track, true);
    this.mic = "live";
    this.report();
  }

  async toggleMic(): Promise<void> {
    if (this.closed || this.quiet) return;
    void this.context.resume().catch(() => undefined);
    if (this.mic !== "muted") {
      this.stopMic();
      return;
    }
    const request = ++this.capture;
    this.mic = "requesting";
    this.error = undefined;
    this.report();
    try {
      this.acceptMic(
        await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        }),
        request,
      );
    } catch {
      if (this.currentCapture(request)) {
        this.error = "Microphone unavailable. You can still listen.";
        this.stopMic();
      }
    }
  }

  setQuiet(quiet: boolean): void {
    if (this.quiet === quiet) return;
    this.quiet = quiet;
    if (quiet && this.mic === "requesting") this.stopMic();
    for (const track of this.stream?.getAudioTracks() ?? []) track.enabled = !quiet;
    for (const id of this.peers.keys()) this.playback.silence(id, quiet || this.silenced.has(id));
    this.speaking = new Set();
    this.report();
  }

  togglePeer(id: string): void {
    if (!this.roster.has(id)) return;
    if (this.silenced.has(id)) this.silenced.delete(id);
    else this.silenced.add(id);
    this.playback.silence(id, this.quiet || this.silenced.has(id));
    this.report();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    window.clearInterval(this.announceInterval);
    window.clearInterval(this.meter);
    this.port.receivers.delete(this.receive);
    for (const id of this.roster) this.presence(id, "leave");
    this.stopMic();
    for (const id of this.peers.keys()) this.depart(id);
    this.playback.close();
    void this.context.close().catch(() => undefined);
  }
}
