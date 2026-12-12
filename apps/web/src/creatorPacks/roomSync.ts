/** No pack inventory broadcast: explicit offer -> explicit accept -> bounded fetch or peer pull. */
import type { PackProgress } from "./DownloadProgress";
import type { SavedPack } from "./library";
import type { RoomState } from "../room";
import { acceptedPart, pruneDisabledPacks } from "./roomPackTransfer";
import { gagAtLaunch, nextGagRound, singleGag, transferAllowed } from "./roomGagPolicy";
import { verifyPackDownload } from "./importDownload";
import { packEnabled, savePack, savedPacks, watchPackLibrary } from "./library";
import { readPackFile, type LoadedBundle } from "./readPack";
import { roomPackSyncEnabled } from "./syncPreference";
import type { IncomingPack, RoomPackBus } from "./roomPackBus";
import {
  decodePackFrame,
  encodePackFrame,
  packChunk,
  roomPackLimit,
  type OfferSource,
  type PackFrame,
  type PackOffer,
} from "./roomWire";

type Send = (wire: string, peer: string) => void;
type Part = Extract<PackFrame, { t: "part" }>;
const offerLife = 180_000;
const roomBytes = 24 * 1024 * 1024;
const memberId = (wire: string) => /^GS([a-z0-9]{12})(?:\(|$)/u.exec(wire)?.[1];
type OfferSeed = Omit<PackOffer, "t" | "token">;
interface Outbound {
  peer: string;
  file?: Blob;
  original?: string;
  purpose: PackOffer["purpose"];
  accepted: boolean;
  ends: number;
}
interface Inbound {
  offer: PackOffer;
  peer: string;
  sender: string;
  ends: number;
  status: IncomingPack["status"];
}
interface Transfer {
  job: Inbound;
  offset: number;
  retryAt: number;
  attempts: number;
  loaded: Blob[];
  controller: AbortController;
}
export class RoomPackSync {
  private readonly outgoing = new Map<string, Outbound>();
  private readonly incoming = new Map<string, Inbound>();
  private readonly cooldowns = new Map<string, number>();
  private readonly pulls = new Map<string, { token: string; at: number }>();
  private inbound: Transfer | undefined;
  private spent = 0;
  private closed = false;
  private processing = false;
  private readonly unbind: () => void;
  private readonly unwatch: () => void;
  private readonly timer = window.setInterval(() => {
    void this.tick();
  }, 240);

  constructor(
    private readonly me: string,
    private readonly room: () => RoomState | undefined,
    private readonly send: Send,
    private readonly bus: RoomPackBus,
  ) {
    this.unbind = bus.bind({
      offer: (peer, data, file, original) => this.offer(peer, data, file, original),
      answer: (token, accepted) => {
        void this.answer(token, accepted);
      },
    });
    this.unwatch = watchPackLibrary(() => {
      void pruneDisabledPacks(this.outgoing);
    });
  }
  close(): void {
    this.closed = true;
    this.inbound?.controller.abort();
    this.inbound = undefined;
    window.clearInterval(this.timer);
    this.unbind();
    this.unwatch();
  }
  private canOffer(): boolean {
    const s = this.room();
    return (
      !this.closed &&
      roomPackSyncEnabled() &&
      !!s &&
      s.players.some(({ id, spectator }) => id === this.me && !spectator)
    );
  }
  private player(id: string) {
    if (id === this.me) return undefined;
    return this.room()?.players.find((p) => p.id === id && !p.spectator);
  }
  private emit(frame: PackFrame, peer: string): void {
    this.send(encodePackFrame(frame), peer);
  }

  private offer(peer: string, seed: OfferSeed, file?: Blob, original?: string): boolean {
    if (!this.canOffer() || !this.player(peer) || this.outgoing.size >= 32) return false;
    if (!this.validOffer(seed, file)) return false;
    const token = Array.from(crypto.getRandomValues(new Uint8Array(12)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    const frame = { ...seed, t: "offer", token } as const;
    if (!decodePackFrame(encodePackFrame(frame))) return false;
    this.outgoing.set(token, {
      peer,
      accepted: false,
      ends: Date.now() + (seed.purpose === "gag" ? 900_000 : offerLife),
      purpose: seed.purpose,
      ...(original ? { original } : {}),
      ...(file ? { file } : {}),
    });
    this.emit(frame, "GS" + peer);
    return true;
  }

  private validOffer(seed: OfferSeed, file?: Blob): boolean {
    if ("bytes" in seed.source && (!file || file.size !== seed.source.bytes)) return false;
    return seed.purpose !== "gag" || nextGagRound(this.room(), seed);
  }

  receive(raw: string, sender: string): void {
    const peer = memberId(sender);
    const player = peer && this.player(peer);
    if (!peer || !player || !this.canOffer()) return;
    const frame = decodePackFrame(raw);
    if (!frame) return;
    switch (frame.t) {
      case "offer":
        this.receiveOffer(frame, peer, player.name);
        break;
      case "answer":
        this.receiveAnswer(frame.token, peer, frame.accepted);
        break;
      case "pull":
        this.receivePull(frame, peer);
        break;
      case "part":
        this.receivePart(frame, peer);
        break;
    }
  }

  private receiveOffer(offer: PackOffer, peer: string, sender: string): void {
    const now = Date.now();
    if (
      this.incoming.has(offer.token) ||
      this.incoming.size >= 12 ||
      now - (this.cooldowns.get(peer) ?? 0) < 8000
    )
      return;
    if (!this.mayReceive(offer, peer)) return;
    this.cooldowns.set(peer, now);
    const job: Inbound = {
      offer,
      peer,
      sender,
      ends: now + (offer.purpose === "gag" ? 900_000 : offerLife),
      status: "offered",
    };
    this.incoming.set(offer.token, job);
    this.report(job, "offered");
  }
  private mayReceive(offer: PackOffer, peer: string): boolean {
    if (offer.purpose === "course") return this.room()?.hostId === peer;
    return offer.purpose !== "gag" || nextGagRound(this.room(), offer);
  }

  private receiveAnswer(token: string, peer: string, accepted: boolean): void {
    const offer = this.outgoing.get(token);
    if (offer?.peer !== peer || offer.ends <= Date.now()) return;
    if (accepted) offer.accepted = true;
    else this.outgoing.delete(token);
  }
  private receivePull(frame: Extract<PackFrame, { t: "pull" }>, peer: string): void {
    const offer = this.outgoing.get(frame.token);
    if (offer?.peer !== peer || !offer.accepted || !offer.file || frame.at >= offer.file.size)
      return;
    this.pulls.set(peer, frame);
  }
  private receivePart(frame: Part, peer: string): void {
    const t = this.inbound;
    if (!t) return;
    const data = acceptedPart(t, frame, peer);
    if (!data) return;
    t.loaded.push(new Blob([data.bytes]));
    t.offset += data.bytes.length;
    t.retryAt = 0;
    t.attempts = 0;
    this.spent += data.bytes.length;
    this.progress(t, { stage: "download", loaded: t.offset, total: data.total });
  }

  private report(job: Inbound, status: IncomingPack["status"], detail?: string): void {
    job.status = status;
    if (!this.closed)
      this.bus.record({
        offer: job.offer,
        sender: job.sender,
        status,
        ...(detail ? { detail } : {}),
      });
  }

  private progress(t: Transfer, progress: PackProgress): void {
    if (this.inbound !== t || this.closed) return;
    const { job } = t;
    job.status = "receiving";
    this.bus.record({ offer: job.offer, sender: job.sender, status: "receiving", progress });
  }

  private async answer(token: string, accepted: boolean): Promise<void> {
    const job = this.incoming.get(token);
    if (!job || !this.mayAnswer(job)) return;
    if (!accepted) {
      this.emit({ t: "answer", token, accepted: false }, "GS" + job.peer);
      this.report(job, "declined");
      return;
    }
    if (this.inbound) {
      this.report(job, "offered", "Finish the other download first.");
      return;
    }
    const n = "bytes" in job.offer.source ? job.offer.source.bytes : roomPackLimit;
    if (this.spent + n > roomBytes) {
      this.report(job, "failed", "Room download budget reached.");
      return;
    }
    const controller = new AbortController();
    const t: Transfer = { job, offset: 0, retryAt: 0, attempts: 0, loaded: [], controller };
    this.inbound = t;
    this.progress(t, {
      stage: "download",
      loaded: 0,
      ...("bytes" in job.offer.source ? { total: n } : {}),
    });
    this.emit({ t: "answer", token, accepted: true }, "GS" + job.peer);
    await this.begin(t, n);
  }

  private mayAnswer(job: Inbound): boolean {
    return (
      job.status === "offered" &&
      this.canOffer() &&
      !!this.player(job.peer) &&
      job.ends > Date.now() &&
      (job.offer.purpose !== "gag" || gagAtLaunch(this.room(), this.me, job.offer))
    );
  }

  private async begin(t: Transfer, n: number): Promise<void> {
    const { job } = t;
    try {
      const local = job.offer.hash
        ? (await savedPacks()).find((p) => p.hash === job.offer.hash)
        : undefined;
      if (this.closed || this.inbound !== t) return;
      if (local && !packEnabled(local))
        throw Error("Enable this pack in Creator Packs before accepting it.");
      if (local) {
        this.progress(t, { stage: "verify" });
        await this.store(t, readPackFile(local.file));
      } else if ("url" in job.offer.source) {
        this.spent += n;
        const { bundle, sha256 } = await verifyPackDownload(
          job.offer.source,
          t.controller.signal,
          (stage) => {
            this.progress(t, stage);
          },
        );
        await this.store(t, Promise.resolve(bundle), { url: job.offer.source.url, sha256 });
      }
    } catch (error) {
      this.fail(t, error);
    }
  }

  private fail(t: Transfer, error: unknown): void {
    if (this.inbound !== t) return;
    this.inbound = undefined;
    t.controller.abort();
    this.report(
      t.job,
      "failed",
      error instanceof Error ? error.message : "Could not receive this pack.",
    );
  }

  private async store(
    t: Transfer,
    pending: Promise<LoadedBundle>,
    download?: SavedPack["download"],
  ): Promise<void> {
    const bundle = await pending;
    if (this.inbound !== t || this.closed) return;
    if (t.job.offer.purpose === "gag" && !singleGag(bundle)) {
      throw Error("This pack does not contain a Gag-o-Gram.");
    }
    const expected = t.job.offer.hash;
    if (expected && bundle.fingerprint !== expected)
      throw Error("This file did not match the offered pack.");
    const { id, version, name } = bundle.root;
    await savePack({
      hash: bundle.fingerprint,
      id,
      version,
      name,
      savedAt: Date.now(),
      source: "room",
      file: bundle.file(),
      ...(download ? { download } : {}),
    });
    if (this.inbound !== t) return;
    this.inbound = undefined;
    this.report(t.job, "received");
  }

  private async serve(): Promise<void> {
    const pair = this.pulls.entries().next().value;
    if (!pair) return;
    const [peer, request] = pair;
    const out = this.outgoing.get(request.token);
    if (out && !transferAllowed(this.room(), out.purpose)) return;
    this.pulls.delete(peer);
    if (!out?.accepted || !out.file || out.peer !== peer || !this.player(peer)) return;
    const data = new Uint8Array(
      await out.file.slice(request.at, request.at + packChunk).arrayBuffer(),
    );
    if (!this.canServe(peer, out.purpose)) return;
    this.emit(
      { t: "part", token: request.token, at: request.at, data: btoa(String.fromCharCode(...data)) },
      "GS" + peer,
    );
  }

  private canServe(peer: string, purpose: PackOffer["purpose"]): boolean {
    return this.canOffer() && transferAllowed(this.room(), purpose) && !!this.player(peer);
  }

  private expire(now: number): void {
    for (const [token, offer] of this.outgoing) if (offer.ends <= now) this.outgoing.delete(token);
    for (const [token, offer] of this.incoming)
      if (offer.ends <= now) {
        if (this.inbound?.job === offer) this.fail(this.inbound, Error("The pack offer expired."));
        this.incoming.delete(token);
        if (offer.status === "offered") this.bus.remove(token);
      }
  }
  private async tick(): Promise<void> {
    const now = Date.now();
    this.expire(now);
    if (this.processing || !this.canOffer()) return;
    this.processing = true;
    try {
      await this.serve();
      const t = this.inbound;
      if (t) await this.pullNext(t, t.job.offer.source, now);
    } catch (error) {
      if (this.inbound) this.fail(this.inbound, error);
    } finally {
      this.processing = false;
    }
  }
  private async pullNext(t: Transfer, source: OfferSource, now: number): Promise<void> {
    if (
      !("bytes" in source) ||
      !this.canOffer() ||
      !transferAllowed(this.room(), t.job.offer.purpose)
    )
      return;
    if (t.job.offer.purpose === "gag" && !gagAtLaunch(this.room(), this.me, t.job.offer)) {
      this.fail(t, Error("The shot started before this Gag-o-Gram was ready."));
      return;
    }
    if (t.offset === source.bytes) {
      this.progress(t, { stage: "verify" });
      await this.store(t, readPackFile(new Blob(t.loaded)));
      return;
    }
    if (now < t.retryAt) return;
    if (t.attempts >= 3) {
      this.fail(t, Error("The sender is no longer available."));
      return;
    }
    t.retryAt = now + 4500;
    t.attempts++;
    this.emit({ t: "pull", token: t.job.offer.token, at: t.offset }, "GS" + t.job.peer);
  }
}
