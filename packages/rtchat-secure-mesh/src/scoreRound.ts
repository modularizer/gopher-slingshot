/** Live score gossip, bounded catch-up, and signed scoreboard receipts over directed RTChat. */
import { digest, packed } from "./identity";
import { fourWayNeighbors } from "./layout";
import { MeshRepairWindow, type RepairOffer } from "./repair";
import { attachRtchatMesh, type RtchatMeshOptions, type RtchatMeshPort } from "./rtchatPort";
import { SecureMesh, type MeshDecision } from "./secureMesh";
import { decodeFetch, encodeFetch, scorePageSize, unpackScore } from "./roundWire";
import { encodeProof } from "./wire";

type Links = Pick<
  RtchatMeshOptions,
  | "client"
  | "authenticatedSeat"
  | "authenticatedTarget"
  | "onError"
  | "pacing"
  | "maxRecordsPerBatch"
  | "batchWindowMs"
>;
export interface ScoreRoundOptions extends Links {
  self: string;
  epoch: string;
  orderedSeats: readonly string[];
  publicKeys: ReadonlyMap<string, string>;
  privateKey: CryptoKey;
  /** Pinned score authors for this round; other admitted seats can take part without submitting. */
  expectedScores?: ReadonlySet<string>;
  onScore?(author: string, score: string): void;
}
type Recorded = { readonly payload: string; readonly wire: string };
export type ScoreRoundStatus = Readonly<{
  scores: number;
  expectedScores: number;
  synced: number;
  seats: number;
}>;

export class ScoreRound {
  private readonly port: RtchatMeshPort;
  private readonly neighbors: ReadonlySet<string>;
  private readonly downstream: readonly string[];
  private readonly expected: readonly string[];
  private readonly expectedSet: ReadonlySet<string>;
  private readonly scores = new Map<string, Recorded>();
  private readonly receipts = new Map<string, Recorded>();
  private readonly repair = new MeshRepairWindow();
  private readonly fetchAfter = new Map<string, number>();
  private readonly seats: readonly string[];
  private readonly roster: ReadonlySet<string>;
  private ownScore = false;
  private closed = false;
  private ackStarted = false;
  private scoreHash?: string;
  private nextFetch = 0;
  private repairGeneration = 0;

  private constructor(
    private readonly options: ScoreRoundOptions,
    private readonly mesh: SecureMesh,
  ) {
    this.seats = [...options.orderedSeats];
    this.roster = new Set(this.seats);
    const topology = fourWayNeighbors(this.seats.length, this.seats.indexOf(options.self));
    this.downstream = this.names(topology.downstream);
    this.neighbors = new Set(this.names(topology.connections));
    this.expected = this.seats.filter((seat) => options.expectedScores?.has(seat) ?? true);
    this.expectedSet = new Set(this.expected);
    this.port = attachRtchatMesh({
      ...options,
      mesh,
      neighbors: this.neighbors,
      onDecision: (decision) => {
        this.observe(decision);
      },
    });
    options.client.on("chat", this.fetchRequest);
  }

  static async open(options: ScoreRoundOptions): Promise<ScoreRound> {
    validateOptions(options);
    // Bind slots and score eligibility to the same epoch as the signed messages.
    const binding = await digest(
      packed(
        options.epoch,
        options.orderedSeats,
        options.orderedSeats.filter((seat) => options.expectedScores?.has(seat) ?? true),
      ),
    );
    const mesh = await SecureMesh.open({
      self: options.self,
      epoch: binding,
      roster: options.publicKeys,
      privateKey: options.privateKey,
      acceptance: "signed-origin",
    });
    return new ScoreRound(options, mesh);
  }

  private names(slots: readonly number[]): string[] {
    return slots.flatMap((index) => {
      const seat = this.seats[index];
      return seat === undefined ? [] : [seat];
    });
  }

  async submit(score: string): Promise<boolean> {
    if (this.closed || this.ownScore || !this.expectedSet.has(this.options.self)) return false;
    this.ownScore = true;
    try {
      const payload = JSON.stringify(["score", score]);
      const { event } = await this.mesh.author(payload);
      if (this.isClosed()) return false;
      const wire = encodeProof(event, []);
      this.scores.set(this.options.self, { payload: score, wire });
      this.fanout(wire, true);
      this.maybeReceipt();
      return true;
    } catch (error) {
      this.ownScore = false;
      throw error;
    }
  }

  private fanout(wire: string, seed = false): void {
    let sent = 0;
    for (const seat of this.downstream) if (this.port.send(seat, [wire])) sent++;
    // An originating device can have only upstream edges after churn. Seed there rather than
    // waiting for another player to discover which otherwise-unknown score it holds.
    if (!seed || sent >= 2) return;
    for (const seat of this.neighbors) {
      if (this.downstream.includes(seat)) continue;
      if (this.port.send(seat, [wire])) sent++;
      if (sent >= 2) return;
    }
  }

  /** One re-seed after reconnect; the signed record is the same and receivers deduplicate it. */
  retryOwnScore(): boolean {
    const local = this.scores.get(this.options.self);
    if (this.closed || !local) return false;
    const target = [...this.downstream, ...this.neighbors].find((seat) =>
      this.options.authenticatedTarget(seat),
    );
    return target ? this.port.send(target, [local.wire]) : false;
  }

  private observe(decision: MeshDecision): void {
    const event = decision.route?.proof.event;
    if (this.closed || decision.status !== "accepted" || !event) return;
    const fields = unpackScore(event.payload);
    if (!fields) return;
    const [kind, payload] = fields;
    const wire = encodeProof(event, []);
    if (kind === "score") this.recordScore(event.author, payload, wire);
    else this.recordReceipt(event.author, payload, wire);
  }

  private recordScore(author: string, payload: string, wire: string): void {
    if (!this.expectedSet.has(author) || this.scores.has(author)) return;
    this.scores.set(author, { payload, wire });
    this.fanout(wire);
    this.maybeReceipt();
    this.options.onScore?.(author, payload);
  }

  private recordReceipt(author: string, payload: string, wire: string): void {
    if (!this.roster.has(author) || this.receipts.has(author) || !/^[0-9a-f]{64}$/u.test(payload))
      return;
    this.receipts.set(author, { payload, wire });
    this.fanout(wire);
  }

  private maybeReceipt(): void {
    if (this.ackStarted || this.scores.size !== this.expected.length) return;
    this.ackStarted = true;
    void this.publishReceipt().catch((error: unknown) => {
      this.options.onError(error);
    });
  }

  private async publishReceipt(): Promise<void> {
    const signed = this.expected.map((seat) => this.scores.get(seat)?.wire);
    const hash = await digest(packed(this.options.epoch, signed));
    if (this.closed) return;
    const { event } = await this.mesh.author(JSON.stringify(["receipt", hash]));
    if (this.isClosed()) return;
    this.scoreHash = hash;
    const wire = encodeProof(event, []);
    this.receipts.set(this.options.self, { payload: hash, wire });
    this.fanout(wire, true);
  }

  private isClosed(): boolean {
    return this.closed;
  }

  get status(): ScoreRoundStatus {
    const synced =
      this.scoreHash === undefined
        ? 0
        : [...this.receipts.values()].filter((receipt) => receipt.payload === this.scoreHash)
            .length;
    return {
      scores: this.scores.size,
      expectedScores: this.expected.length,
      synced,
      seats: this.seats.length,
    };
  }

  /** Supply current connected neighbors. Stays at one request per tick and two per missing page. */
  catchUp(offers: readonly RepairOffer[], now: number): boolean {
    if (this.closed || now < this.nextFetch) return false;
    const neighbors = offers.filter(
      (offer) => this.neighbors.has(offer.seat) && this.options.authenticatedTarget(offer.seat),
    );
    const kind = this.scoreHash ? "receipt" : "score";
    const authors = kind === "receipt" ? this.seats : this.expected;
    for (let start = 0; start < authors.length; start += scorePageSize)
      if (this.fetchPage(start, kind, authors, neighbors, now)) return true;
    return false;
  }

  private fetchPage(
    start: number,
    kind: "score" | "receipt",
    authors: readonly string[],
    offers: readonly RepairOffer[],
    now: number,
  ): boolean {
    const records = kind === "receipt" ? this.receipts : this.scores;
    const missing = authors
      .slice(start, start + scorePageSize)
      .filter((seat) => !records.has(seat));
    if (!missing.length) return false;
    const ordered = prioritizeOffers(offers, missing, this.options.self, this.repairGeneration);
    const decision = this.repair.request(kind + ":" + start.toString(), ordered, now);
    if (decision.status !== "request") return false;
    const target = this.options.authenticatedTarget(decision.seat);
    if (!target) return false;
    this.nextFetch = now + 100;
    try {
      this.options.client.sendOverRTC(
        "chat",
        encodeFetch(this.options.epoch, kind, missing),
        target,
      );
    } catch (error) {
      this.options.onError(error);
    }
    return true;
  }

  private fetchRequest = (raw: unknown, sender: unknown): void => {
    if (this.closed || typeof sender !== "string") return;
    const seat = this.options.authenticatedSeat(sender);
    if (!seat || !this.neighbors.has(seat)) return;
    const requested = decodeFetch(raw, this.options.epoch);
    if (!requested) return;
    const now = performance.now();
    if (now < (this.fetchAfter.get(seat) ?? 0)) return;
    this.fetchAfter.set(seat, now + 100);
    const records = requested.kind === "receipt" ? this.receipts : this.scores;
    const have = requested.seats.flatMap((author) => {
      const entry = records.get(author);
      return entry ? [entry.wire] : [];
    });
    if (have.length) this.port.send(seat, have);
  };

  /** Retry an exhausted page after routes or reachability change, without changing roster slots. */
  resetRepair(): void {
    this.repair.reset();
    this.repairGeneration++;
  }

  setSendRate(bytesPerSecond: number): boolean {
    return this.port.setSendRate(bytesPerSecond);
  }
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.port.close();
    this.options.client.off("chat", this.fetchRequest);
  }
}

function prioritizeOffers(
  offers: readonly RepairOffer[],
  missing: readonly string[],
  self: string,
  generation: number,
): RepairOffer[] {
  const ordered = offers.slice().sort((a, b) => a.seat.localeCompare(b.seat));
  let rotation = generation;
  for (const letter of self) rotation += letter.charCodeAt(0);
  return ordered.map((offer, i) => ({
    seat: offer.seat,
    rttMs: missing.includes(offer.seat)
      ? 0
      : Math.max(1, offer.rttMs) + ((i + rotation) % ordered.length) * 2,
  }));
}

function validateOptions(options: ScoreRoundOptions): void {
  const seats = new Set(options.orderedSeats);
  if (seats.size !== options.orderedSeats.length || seats.size !== options.publicKeys.size)
    throw new TypeError("Roster order must be unique and match the pinned keys");
  if (!seats.has(options.self) || ![...seats].every((seat) => options.publicKeys.has(seat)))
    throw new TypeError("Roster seats must be authenticated by the pinned keys");
  if (options.expectedScores && ![...options.expectedScores].every((seat) => seats.has(seat)))
    throw new TypeError("Expected scores must be from roster seats");
  if (!/^[a-zA-Z0-9_-]{1,80}$/u.test(options.epoch)) throw new TypeError("Invalid round ID");
}
