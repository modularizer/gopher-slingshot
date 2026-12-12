/** Authenticated low-latency voice over a bounded subset of existing RTChat connections. */
import { digest, packed, pinRoster, sign, verify } from "./identity";
import { resolveVoiceConfig, type VoiceMeshOptions } from "./voiceConfig";
import { openVoiceLink, sendAudio, sendFloor, type VoiceLink } from "./voiceLink";
import { voiceTargets, type VoiceRouting } from "./voiceRoutes";
import {
  intentLeaseMs,
  voiceLeaseMs as leaseMs,
  voiceHeader as header,
  maxOpusFrame as maxFrame,
  voiceSignatureSize as sigSize,
  voiceSequenceLimit as sequenceLimit,
  voiceControl,
  voiceFields,
  voiceFresh,
  voiceGrants,
  type VoiceControl,
} from "./voiceWire";

type Floors = [version: number, expires: number, active: [number, number][]];
const ecdsa = { name: "ECDSA", hash: "SHA-256" };

export class RtchatVoiceMesh {
  private readonly links = new Map<number, VoiceLink>();
  private readonly intents = new Map<number, { version: number; on: boolean; wire: string }>();
  private readonly windows = new Map<number, { high: number; seen: Set<number> }>();
  private readonly pending = new Map<number, number>();
  private readonly demand = new Set<number>();
  private readonly controls = new Map<number, number>();
  private wanted = false;
  private lastRenew = 0;
  private grants = new Map<number, number>();
  private floorWire = "";
  private floorVersion = 0;
  private grantCounter = 0;
  private expires = 0;
  private sequence = 0;
  private requestVersion = 0;
  private ticking = false;
  private busy = false;
  private closed = false;
  private readonly timer: ReturnType<typeof setInterval>;
  private readonly index: number;
  private readonly owner: number;
  private readonly neighbors: readonly number[];

  private constructor(
    private readonly config: VoiceMeshOptions,
    private readonly keys: ReadonlyMap<string, CryptoKey>,
    private readonly scope: string,
    private readonly mediaScope: Uint8Array<ArrayBuffer>,
    private readonly maxSpeakers: number,
    private readonly seats: readonly string[],
    private readonly routes: VoiceRouting,
  ) {
    this.index = this.seats.indexOf(config.self);
    this.owner = this.seats.indexOf(config.floorOwner);
    this.neighbors = routes.links[this.index] ?? [];
    this.timer = setInterval(() => {
      this.sync();
    }, 250);
    this.sync();
  }

  static async open(config: VoiceMeshOptions): Promise<RtchatVoiceMesh> {
    const { seats, max, routes } = resolveVoiceConfig(config);
    const pinned = await pinRoster(config.epoch, config.publicKeys, "signed-origin");
    const scope = await digest(
      packed(
        "rtchat-voice-routes-v2",
        pinned.scope,
        seats,
        config.floorOwner,
        max,
        routes.tree,
        routes.parents,
      ),
    );
    const mediaScope = new TextEncoder().encode("rtchat-voice-frame-v1:" + scope);
    return new RtchatVoiceMesh(config, pinned.publicKeys, scope, mediaScope, max, seats, routes);
  }

  get canSpeak(): boolean {
    return !this.closed && this.wanted && this.expires > Date.now() && this.grants.has(this.index);
  }
  get speakers(): readonly string[] {
    return this.expires > Date.now() ? [...this.grants.keys()].map((slot) => this.name(slot)) : [];
  }
  get audioNeighbors(): readonly string[] {
    return this.neighbors.map((slot) => this.name(slot));
  }

  sync(): void {
    if (this.closed) return;
    for (const slot of this.neighbors) this.syncLink(slot);
    this.syncFloor();
  }
  private name(slot: number): string {
    return this.seats[slot] ?? "";
  }
  private isClosed(): boolean {
    return this.closed;
  }

  private syncLink(slot: number): void {
    const peer = this.config.peer(this.name(slot));
    const current = this.links.get(slot);
    if (peer === current?.pc) return;
    if (current) {
      current.voice.close();
      current.floor.close();
      this.links.delete(slot);
    }
    if (!peer || peer.connectionState !== "connected") return;
    try {
      const link = openVoiceLink(peer);
      const { voice, floor } = link;
      this.links.set(slot, link);
      voice.onmessage = (event: MessageEvent<unknown>) => {
        if (this.links.get(slot) !== link || !(event.data instanceof ArrayBuffer)) return;
        void this.receiveAudio(slot, event.data).catch((e: unknown) => this.config.onError?.(e));
      };
      if (!this.floorPeers().includes(slot)) return;
      floor.onopen = () => {
        if (this.floorWire) sendFloor(floor, this.floorWire);
        for (const intent of this.intents.values()) sendFloor(floor, intent.wire);
      };
      floor.onmessage = (event: MessageEvent<unknown>) => {
        if (this.links.get(slot) !== link || typeof event.data !== "string") return;
        const pending = this.controls.get(slot) ?? 0;
        if (pending >= 24) return;
        this.controls.set(slot, pending + 1);
        void this.receiveControl(slot, event.data)
          .catch((e: unknown) => this.config.onError?.(e))
          .finally(() => {
            this.controls.set(slot, (this.controls.get(slot) ?? 1) - 1);
          });
      };
    } catch (e) {
      this.config.onError?.(e);
    }
  }

  private syncFloor(): void {
    if (this.expires && this.expires <= Date.now()) {
      this.expires = 0;
      this.grants.clear();
      this.windows.clear();
      this.config.onFloor?.([]);
    }
    if (this.wanted && Date.now() - this.lastRenew >= 3000)
      void this.requestSpeak(true).catch((e: unknown) => this.config.onError?.(e));
    if (this.owner === this.index) this.maintainFloor();
  }
  private maintainFloor(): void {
    for (const seat of this.demand.keys()) {
      const latest = this.intents.get(seat);
      if (!latest || Date.now() - latest.version > intentLeaseMs) this.demand.delete(seat);
    }
    if (
      this.expires < Date.now() + leaseMs / 2 ||
      [...this.grants.keys()].some((seat) => !this.demand.has(seat))
    )
      this.publishFloor();
  }

  async requestSpeak(enabled: boolean): Promise<void> {
    if (this.closed) return;
    this.wanted = enabled;
    this.lastRenew = Date.now();
    const version = Math.max(Date.now(), this.requestVersion + 1);
    this.requestVersion = version;
    const message = ["i", this.index, version, enabled] as const;
    const signature = await sign(this.config.privateKey, packed(this.scope, ...message));
    if (!this.isClosed() && version === this.requestVersion)
      await this.receiveControl(-1, JSON.stringify([...message, signature]));
  }

  private relayControl(from: number, wire: string): void {
    for (const to of this.floorPeers()) {
      const link = this.links.get(to);
      if (link && to !== from) sendFloor(link.floor, wire);
    }
  }

  private async receiveControl(from: number, wire: string): Promise<void> {
    if (this.closed) return;
    const message = voiceControl(wire);
    if (!message) return;
    if (message[0] === "i") await this.receiveIntent(from, wire, message);
    else await this.receiveFloor(from, wire, message);
  }

  private async receiveIntent(
    from: number,
    wire: string,
    [kind, seat, version, on, signature]: VoiceControl,
  ) {
    const key = this.keys.get(this.name(seat));
    const newer = () => version > (this.intents.get(seat)?.version ?? 0);
    if (!key || typeof on !== "boolean" || !newer()) return;
    if (Math.abs(version - Date.now()) > intentLeaseMs + 5000) return;
    const valid = await verify(key, signature, packed(this.scope, kind, seat, version, on));
    if (!valid || this.closed || !newer()) return;
    this.intents.set(seat, { version, on, wire });
    this.relayControl(from, wire);
    if (this.index === this.owner) this.updateDemand(seat, on);
  }
  private updateDemand(seat: number, on: boolean): void {
    const changed = on ? !this.demand.has(seat) : this.demand.has(seat);
    if (on) this.demand.add(seat);
    else this.demand.delete(seat);
    if (changed) this.publishFloor();
  }

  private async receiveFloor(
    from: number,
    wire: string,
    [kind, version, expires, value, signature]: VoiceControl,
  ) {
    const newer = () => version > this.floorVersion && expires > Date.now();
    if (!newer() || expires > Date.now() + leaseMs + 5000) return;
    const entries = voiceGrants(value, this.seats.length, this.maxSpeakers);
    if (!entries) return;
    const valid = await verify(
      this.keys.get(this.name(this.owner)),
      signature,
      packed(this.scope, kind, version, expires, value),
    );
    if (!valid || this.closed || !newer()) return;
    this.applyFloor(entries, version, expires, wire);
    this.relayControl(from, wire);
  }

  private applyFloor(
    entries: Map<number, number>,
    version: number,
    expires: number,
    wire: string,
  ): void {
    const changed =
      entries.size !== this.grants.size ||
      [...entries].some(([seat, generation]) => this.grants.get(seat) !== generation);
    for (const [seat, generation] of this.grants)
      if (entries.get(seat) !== generation) this.windows.delete(seat);
    this.floorWire = wire;
    this.floorVersion = version;
    this.expires = expires;
    this.grants = entries;
    if (changed) this.config.onFloor?.(this.speakers);
  }

  private publishFloor(): void {
    if (this.ticking || this.closed) return;
    this.ticking = true;
    const desired = () => [...this.demand.keys()].slice(0, this.maxSpeakers);
    const active = desired().map((seat): [number, number] => [
      seat,
      this.grants.get(seat) ?? ++this.grantCounter,
    ]);
    const [version, expires, grants]: Floors = [
      Math.max(Date.now(), this.floorVersion + 1),
      Date.now() + leaseMs,
      active,
    ];
    const message = ["f", version, expires, grants] as const;
    void sign(this.config.privateKey, packed(this.scope, ...message))
      .then((sig) => this.receiveControl(-1, JSON.stringify([...message, sig])))
      .catch((e: unknown) => this.config.onError?.(e))
      .finally(() => {
        this.ticking = false;
        if (!this.closed && active.map(([seat]) => seat).join(",") !== desired().join(","))
          this.publishFloor();
      });
  }

  private input(data: ArrayBuffer): Uint8Array<ArrayBuffer> {
    const signed = new Uint8Array(this.mediaScope.length + data.byteLength - sigSize);
    signed.set(this.mediaScope);
    signed.set(new Uint8Array(data, 0, data.byteLength - sigSize), this.mediaScope.length);
    return signed;
  }

  /** One Opus packet (nominally 20 ms). Drops under pressure rather than batching. */
  async sendOpus(opus: Uint8Array): Promise<boolean> {
    const grant = this.grants.get(this.index);
    if (
      !grant ||
      !this.canSpeak ||
      this.busy ||
      opus.byteLength < 1 ||
      opus.byteLength > maxFrame ||
      this.sequence >= sequenceLimit
    )
      return false;
    this.busy = true;
    try {
      const packet = new ArrayBuffer(header + opus.byteLength + sigSize);
      const tag = new DataView(packet);
      tag.setUint16(0, this.index);
      tag.setUint32(2, grant);
      tag.setUint32(6, ++this.sequence);
      tag.setUint32(10, Date.now() >>> 0);
      new Uint8Array(packet, header, opus.byteLength).set(opus);
      const sig = await crypto.subtle.sign(ecdsa, this.config.privateKey, this.input(packet));
      if (!this.grantedToSend(grant)) return false;
      new Uint8Array(packet, packet.byteLength - sigSize).set(new Uint8Array(sig));
      this.relayAudio(this.index, -1, packet);
      return true;
    } finally {
      this.busy = false;
    }
  }

  private grantedToSend(grant: number): boolean {
    return this.canSpeak && this.grants.get(this.index) === grant;
  }

  private floorPeers(): readonly number[] {
    return this.routes.tree[this.index] ?? [];
  }
  private relayAudio(source: number, from: number, packet: ArrayBuffer): void {
    for (const to of voiceTargets(this.routes, source, this.index, from)) {
      const link = this.links.get(to);
      if (link) sendAudio(link.voice, packet);
    }
  }

  private hasFrame(slot: number, seq: number): boolean {
    const w = this.windows.get(slot);
    return Boolean(w && (w.seen.has(seq) || seq + 24 <= w.high));
  }
  private rememberFrame(slot: number, seq: number): void {
    const w = this.windows.get(slot) ?? { high: 0, seen: new Set<number>() };
    this.windows.set(slot, w);
    w.high = Math.max(w.high, seq);
    w.seen.add(seq);
    for (const n of w.seen) if (n + 24 <= w.high) w.seen.delete(n);
  }

  private async authenticateAudio(from: number, packet: ArrayBuffer) {
    const fields = voiceFields(packet);
    if (!fields || fields.slot === this.index) return;
    const { slot, generation, seq, sent } = fields;
    if (!this.validAudioParent(slot, from)) return;
    const fresh = () => this.audioFresh(slot, generation, sent);
    const key = this.keys.get(this.name(slot));
    if (!key || !fresh() || this.hasFrame(slot, seq)) return;
    const valid = await crypto.subtle.verify(
      ecdsa,
      key,
      new Uint8Array(packet, packet.byteLength - sigSize),
      this.input(packet),
    );
    if (!valid || !fresh()) return;
    return fields;
  }

  private validAudioParent(source: number, from: number): boolean {
    const parents = this.routes.parents[source];
    return parents ? parents[this.index] === from : this.floorPeers().includes(from);
  }

  private audioFresh(slot: number, generation: number, sent: number): boolean {
    return voiceFresh(sent) && this.expires > Date.now() && this.grants.get(slot) === generation;
  }

  private async receiveAudio(from: number, packet: ArrayBuffer): Promise<void> {
    if (this.closed || (this.pending.get(from) ?? 0) >= 12) return;
    this.pending.set(from, (this.pending.get(from) ?? 0) + 1);
    try {
      const fields = await this.authenticateAudio(from, packet);
      if (!fields || this.isClosed() || this.hasFrame(fields.slot, fields.seq)) return;
      this.rememberFrame(fields.slot, fields.seq);
      this.relayAudio(fields.slot, from, packet);
      this.config.onAudio(
        this.name(fields.slot),
        new Uint8Array(packet.slice(header, -sigSize)),
        fields.seq,
        this.name(from),
      );
    } finally {
      this.pending.set(from, (this.pending.get(from) ?? 1) - 1);
    }
  }

  close(): void {
    this.closed = true;
    clearInterval(this.timer);
    for (const link of this.links.values()) {
      link.voice.close();
      link.floor.close();
    }
    this.links.clear();
    this.grants.clear();
    this.config.onFloor?.([]);
  }
}
