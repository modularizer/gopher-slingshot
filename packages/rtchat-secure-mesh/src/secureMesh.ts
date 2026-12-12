/** One roster epoch of origin authentication, route verification and exactly-once delivery. */
import { digest, eventInput, hopInput, packed, pinRoster, sign, verify } from "./identity";
import {
  fitsPayload,
  isSignature,
  decodeProof,
  encodeProof,
  meshLimits,
  sequence,
  type Event,
  type Proof,
} from "./wire";
import { RouteLedger, type RouteDecision } from "./ledger";

export type MeshAcceptance = "independent-paths" | "signed-origin";

export type MeshConfig = Readonly<{
  self: string;
  epoch: string;
  roster: ReadonlyMap<string, string>;
  privateKey: CryptoKey;
  acceptance?: MeshAcceptance;
}>;
export type Authored = Readonly<{ event: Event }>;
export type VerifiedRoute = Readonly<{ proof: Proof }>;
export type MeshDecision = Readonly<{
  status: RouteDecision["status"] | "invalid" | "busy" | "replayed";
  route?: VerifiedRoute;
}>;

export class SecureMesh {
  private ledger = new RouteLedger();
  private authored = new WeakMap<Authored, string>();
  private verified = new WeakMap<VerifiedRoute, string>();
  private proofCache = new Map<string, true>();
  private hashes = new Map<string, { hash: string; eventSig: string }>();
  private busy = 0;
  private next = 1;

  private constructor(
    readonly self: string,
    private readonly key: CryptoKey,
    private readonly scope: string,
    private readonly keys: ReadonlyMap<string, CryptoKey>,
    private readonly acceptance: MeshAcceptance,
  ) {}

  static async open(config: MeshConfig): Promise<SecureMesh> {
    const acceptance = config.acceptance ?? "independent-paths";
    const { scope, publicKeys } = await pinRoster(config.epoch, config.roster, acceptance);
    const proof = packed("rtchat-mesh-local-key-v1", scope, config.self);
    if (!(await verify(publicKeys.get(config.self), await sign(config.privateKey, proof), proof)))
      throw new TypeError("Private key does not match the pinned seat");
    return new SecureMesh(config.self, config.privateKey, scope, publicKeys, acceptance);
  }

  /** Sign a fresh verifier challenge bound to a connection transcript known to both endpoints. */
  async signLinkChallenge(verifier: string, nonce: string, transcript: string): Promise<string> {
    return sign(this.key, this.linkInput(this.self, verifier, nonce, transcript));
  }

  /** Check this on the specific connection before granting the peer its roster identity. */
  async verifyLinkChallenge(
    seat: string,
    nonce: string,
    transcript: string,
    signature: string,
  ): Promise<boolean> {
    if (!this.keys.has(seat) || seat === this.self || !isSignature(signature)) return false;
    return verify(
      this.keys.get(seat),
      signature,
      this.linkInput(seat, this.self, nonce, transcript),
    );
  }

  private linkInput(
    prover: string,
    verifier: string,
    nonce: string,
    transcript: string,
  ): Uint8Array<ArrayBuffer> {
    if (!this.keys.has(prover) || !this.keys.has(verifier) || prover === verifier)
      throw new TypeError("Unknown or identical link seats");
    if (!/^[0-9a-f]{64}$/u.test(nonce) || !/^[0-9a-f]{64}$/u.test(transcript))
      throw new TypeError("Use a fresh 32-byte nonce and a 32-byte transcript hash");
    return packed("rtchat-mesh-adjacent-link-v1", this.scope, prover, verifier, nonce, transcript);
  }

  async author(payload: string): Promise<Authored> {
    if (!fitsPayload(payload) || !sequence(this.next))
      throw new RangeError("Payload or author epoch limit exceeded");
    const event = { author: this.self, sequence: this.next++, payload };
    const input = eventInput(this.scope, event);
    const [hash, signature] = await Promise.all([digest(input), sign(this.key, input)]);
    const authored = Object.freeze({ event: Object.freeze({ ...event, signature }) });
    this.authored.set(authored, hash);
    return authored;
  }

  async sendAuthored(authored: Authored, to: string): Promise<string> {
    const hash = this.authored.get(authored);
    if (!hash) throw new TypeError("Use an event authored by this mesh");
    return this.append(authored.event, [], hash, to);
  }

  async forward(route: VerifiedRoute, to: string): Promise<string> {
    const hash = this.verified.get(route);
    if (!hash) throw new TypeError("Use a route verified by this mesh");
    return this.append(route.proof.event, route.proof.hops, hash, to);
  }

  private async append(
    event: Event,
    route: Proof["hops"],
    hash: string,
    to: string,
  ): Promise<string> {
    if (
      !this.keys.has(to) ||
      to === this.self ||
      to === event.author ||
      route.some((hop) => hop.to === to)
    )
      throw new TypeError("Invalid next route seat");
    if (this.acceptance === "signed-origin") return encodeProof(event, []);
    if (route.length >= meshLimits.routeHops) throw new RangeError("Route hop limit exceeded");
    const previous = route.at(-1)?.signature ?? event.signature;
    const signature = await sign(this.key, hopInput(hash, previous, this.self, to));
    return encodeProof(event, [...route, { to, signature }]);
  }

  async receive(raw: unknown, from: string): Promise<MeshDecision> {
    if (this.busy >= meshLimits.verificationJobs) return { status: "busy" };
    if (!this.keys.has(from) || from === this.self) return { status: "invalid" };
    const proof = decodeProof(raw);
    if (!proof) return { status: "invalid" };
    const relays = this.routeRelays(proof, from);
    if (!relays) return { status: "invalid" };
    const token = proof.hops.at(-1)?.signature ?? proof.event.signature;
    this.busy++;
    try {
      return await this.verifyAndApply(proof, relays, token);
    } finally {
      this.busy--;
    }
  }

  private async verifyAndApply(
    proof: Proof,
    relays: string[],
    token: string,
  ): Promise<MeshDecision> {
    const hash = await this.eventHash(proof.event);
    if (!hash) return { status: "invalid" };
    const cacheKey = hash + token;
    if (this.proofCache.has(cacheKey)) return { status: "replayed" };
    if (!(await this.verifyRoute(proof, hash))) return { status: "invalid" };
    if (this.proofCache.has(cacheKey)) return { status: "replayed" };
    this.remember(cacheKey);
    return this.apply(proof, hash, relays);
  }

  private routeRelays(proof: Proof, from: string): string[] | undefined {
    if (this.acceptance === "signed-origin")
      return proof.hops.length === 0 && proof.event.author !== this.self ? [] : undefined;
    return this.strictRoute(proof, from);
  }

  private strictRoute(proof: Proof, from: string): string[] | undefined {
    const seats = [proof.event.author, ...proof.hops.map((hop) => hop.to)];
    if (seats.at(-1) !== this.self || seats.at(-2) !== from || new Set(seats).size !== seats.length)
      return;
    if (!seats.every((seat) => this.keys.has(seat))) return;
    return seats.slice(1, -1);
  }

  private async eventHash(event: Event): Promise<string | undefined> {
    const key = event.author + ":" + event.sequence.toString();
    const input = eventInput(this.scope, event);
    const hash = await digest(input);
    const known = this.hashes.get(key);
    if (known?.hash === hash && known.eventSig === event.signature) return hash;
    if (!(await verify(this.keys.get(event.author), event.signature, input))) return;
    if (!known) this.hashes.set(key, { hash, eventSig: event.signature });
    return hash;
  }

  private async verifyRoute(proof: Proof, hash: string): Promise<boolean> {
    let previous = proof.event.signature;
    let last = proof.event.author;
    for (const hop of proof.hops) {
      if (
        !(await verify(this.keys.get(last), hop.signature, hopInput(hash, previous, last, hop.to)))
      )
        return false;
      previous = hop.signature;
      last = hop.to;
    }
    return true;
  }

  private remember(signature: string): void {
    if (this.proofCache.size >= 1024) {
      const oldest = this.proofCache.keys().next().value;
      if (oldest) this.proofCache.delete(oldest);
    }
    this.proofCache.set(signature, true);
  }

  private apply(proof: Proof, hash: string, relays: string[]): MeshDecision {
    const { author, sequence: n } = proof.event;
    const result = this.ledger.record(author + ":" + n.toString(), hash, relays);
    if (!result.forward) return { status: result.status };
    const route = Object.freeze({ proof });
    this.verified.set(route, hash);
    return { status: result.status, route };
  }
}
