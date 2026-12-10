/** One audio-only WebRTC connection, negotiated over an already connected RTChat peer. */
import { buildSignaling } from "../signalingConfig";
import type { VoicePort } from "./voicePort";
import type { VoiceSignal } from "./voiceWire";

type MediaSignal = Extract<VoiceSignal, { to: string }>;

export class VoiceLink {
  readonly pc = new RTCPeerConnection({
    iceServers: buildSignaling.webrtc?.iceServers ?? [{ urls: "stun:stun4.l.google.com:19302" }],
    bundlePolicy: "max-bundle",
  });
  private readonly sender: RTCRtpSender;
  private pending: RTCIceCandidateInit[] = [];
  private buffered: RTCIceCandidateInit[] = [];
  private announced = false;
  private closed = false;
  private answered = false;
  private readonly createdAt = Date.now();

  constructor(
    private readonly port: VoicePort,
    readonly peer: string,
    private readonly self: string,
    private readonly other: string,
    readonly id: string,
    local: MediaStreamTrack | null,
    onTrack: (track: MediaStreamTrack) => void,
  ) {
    const transceiver = this.pc.addTransceiver("audio", { direction: "sendrecv" });
    this.sender = transceiver.sender;
    this.setMic(local);
    this.pc.ontrack = ({ track }) => {
      if (!this.closed && track.kind === "audio") onTrack(track);
    };
    this.pc.onicecandidate = ({ candidate }) => {
      if (this.closed || !candidate) return;
      const ice = candidate.toJSON();
      if (this.announced) this.send({ kind: "ice", ice });
      else if (this.buffered.length < 32) this.buffered.push(ice);
    };
  }

  private send(
    message: { kind: "ice"; ice: RTCIceCandidateInit } | { kind: "offer" | "answer"; sdp: string },
  ): void {
    this.port.send(this.peer, { ...message, from: this.self, to: this.other, call: this.id });
  }

  private announce(kind: "offer" | "answer"): void {
    const sdp = this.pc.localDescription?.sdp;
    if (this.closed || !sdp) return;
    this.send({ kind, sdp });
    this.announced = true;
    for (const ice of this.buffered) this.send({ kind: "ice", ice });
    this.buffered = [];
  }

  async offer(): Promise<void> {
    await this.pc.setLocalDescription(await this.pc.createOffer());
    this.announce("offer");
  }

  async receive(signal: MediaSignal): Promise<void> {
    if (this.closed) return;
    if (signal.kind === "ice") {
      if (this.pc.remoteDescription) await this.addIce(signal.ice);
      else if (this.pending.length < 32) this.pending.push(signal.ice);
      return;
    }
    if (this.answered) return;
    this.answered = true;
    await this.pc.setRemoteDescription({ type: signal.kind, sdp: signal.sdp });
    for (const ice of this.pending.splice(0)) await this.addIce(ice);
    if (signal.kind === "offer") await this.answer();
  }

  private async answer(): Promise<void> {
    if (this.closed) return;
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    this.announce("answer");
  }

  private async addIce(ice: RTCIceCandidateInit): Promise<void> {
    try {
      await this.pc.addIceCandidate(ice);
    } catch {
      // A stale candidate must not interrupt a valid call.
    }
  }

  setMic(track: MediaStreamTrack | null): void {
    void this.sender.replaceTrack(track).catch(() => undefined);
  }

  get stale(): boolean {
    return (
      this.closed ||
      this.pc.connectionState === "failed" ||
      (this.pc.connectionState !== "connected" && Date.now() - this.createdAt > 12_000)
    );
  }

  close(): void {
    this.closed = true;
    this.pc.close();
  }
}
