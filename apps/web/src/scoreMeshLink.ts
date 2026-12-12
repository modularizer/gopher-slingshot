/** One ordered WebRTC data channel per selected link, with bounded signaling and send queues. */
import { buildSignaling } from "./signalingConfig";
import type { LinkSignal } from "./scoreMeshWire";

const packetBudget = 128 * 1024;
const maxBuffered = 512 * 1024;

export class ScoreMeshLink {
  readonly rtc = new RTCPeerConnection(
    buildSignaling.webrtc ?? { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] },
  );
  readonly started = Date.now();
  private channel: RTCDataChannel | undefined;
  private announced = false;
  private pendingLocal: RTCIceCandidateInit[] = [];
  private pendingRemote: RTCIceCandidateInit[] = [];
  private queue = Promise.resolve();

  constructor(
    readonly attempt: string,
    private readonly self: string,
    private readonly signal: (value: LinkSignal) => void,
    private readonly message: (value: unknown) => void,
    private readonly opened: () => void,
  ) {
    this.rtc.onicecandidate = ({ candidate }) => {
      if (!candidate) return;
      const value = candidate.toJSON();
      if (this.announced) this.sendIce(value);
      else if (this.pendingLocal.length < 64) this.pendingLocal.push(value);
    };
    this.rtc.ondatachannel = ({ channel }) => {
      if (channel.label === "gopher-room-log" && !this.channel) this.use(channel);
      else channel.close();
    };
  }

  private use(channel: RTCDataChannel): void {
    this.channel = channel;
    channel.onmessage = ({ data }) => {
      this.message(data);
    };
    channel.onopen = () => {
      this.opened();
    };
  }

  private sendIce(candidate: RTCIceCandidateInit): void {
    this.signal({ kind: "ice", from: this.self, attempt: this.attempt, candidate });
  }

  private async announce(type: "offer" | "answer", desc: RTCSessionDescriptionInit): Promise<void> {
    await this.rtc.setLocalDescription(desc);
    const sdp = this.rtc.localDescription?.sdp;
    if (!sdp) throw new Error("Missing local SDP");
    this.signal({
      kind: "sdp",
      from: this.self,
      attempt: this.attempt,
      description: { type, sdp },
    });
    this.announced = true;
    this.pendingLocal.forEach((candidate) => {
      this.sendIce(candidate);
    });
    this.pendingLocal = [];
  }

  async offer(): Promise<void> {
    this.use(this.rtc.createDataChannel("gopher-room-log"));
    await this.announce("offer", await this.rtc.createOffer());
  }

  receive(signal: LinkSignal): void {
    if (signal.attempt !== this.attempt) return;
    this.queue = this.queue
      .then(async () => {
        if (signal.kind === "ice") {
          if (this.rtc.remoteDescription) await this.rtc.addIceCandidate(signal.candidate);
          else if (this.pendingRemote.length < 64) this.pendingRemote.push(signal.candidate);
          return;
        }
        if (this.rtc.remoteDescription) return;
        await this.rtc.setRemoteDescription(signal.description);
        for (const candidate of this.pendingRemote.splice(0))
          await this.rtc.addIceCandidate(candidate);
        if (signal.description.type === "offer")
          await this.announce("answer", await this.rtc.createAnswer());
      })
      .catch(() => {
        this.close();
      });
  }

  get open(): boolean {
    return this.channel?.readyState === "open";
  }
  get expired(): boolean {
    return (
      ["failed", "closed"].includes(this.rtc.connectionState) ||
      (!this.open && Date.now() - this.started > 12_000)
    );
  }

  send(data: string, bufferLimit = maxBuffered): void {
    const c = this.channel;
    // A busy edge drops eager copies. The inventory poll recovers them later.
    if (
      !c ||
      c.readyState !== "open" ||
      c.bufferedAmount + (bufferLimit === maxBuffered ? 0 : data.length) > bufferLimit ||
      data.length > packetBudget
    )
      return;
    try {
      c.send(data);
    } catch {
      this.close();
    }
  }

  close(): void {
    this.channel?.close();
    this.rtc.close();
  }
}
