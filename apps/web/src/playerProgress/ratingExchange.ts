/** Automatic discovery of rating summaries from current room peers; no stats sent during a shot or by signaling. */
import { canRunSupplemental, onSupplementalBudget, supplementalIdle } from "../supplementalBudget";
import type { RoomState } from "../room";
import {
  decodeRating,
  encodeRating,
  ownRating,
  rememberPeerRatings,
  isRatingFrame,
  type RatingSample,
} from "./peerRatings";
import { forgetRoomRatings, rememberRoomPeerProfile, rememberRoomRating } from "./roomRatings";
import { playedMilestone } from "./playedMilestones";
import { savedBadges } from "./rewards";
import {
  decodeRoomPeerProfile,
  encodeRoomPeerProfile,
  maxRoomPeerProfileSize,
  roomPeerProfilePrefix,
  type RoomPeerProfile,
} from "./roomPeerProfiles";
import { readRatingSummary } from "./ratingSummary";

const solicitation = "gopher-rating-request:1";
const profileRequest = "gopher-room-profile-request:1";
const maxIdentities = 128;

type Frame = RatingSample | RoomPeerProfile | "request" | "profile";
function decodeFrame(raw: string): Frame | undefined {
  if (raw === solicitation) return "request";
  if (raw === profileRequest) return "profile";
  return raw.startsWith(roomPeerProfilePrefix) ? decodeRoomPeerProfile(raw) : decodeRating(raw);
}

function classifyFrame(raw: unknown): { length: number; key: string } | undefined {
  if (raw === solicitation) return { length: 180, key: "q:" };
  if (raw === profileRequest) return { length: 180, key: "x:" };
  if (isRatingFrame(raw)) return { length: 180, key: "r:" };
  if (typeof raw === "string" && raw.startsWith(roomPeerProfilePrefix))
    return { length: maxRoomPeerProfileSize, key: "p:" };
  return undefined;
}

function localRoomProfile(
  value: NonNullable<Awaited<ReturnType<typeof readRatingSummary>>>,
): string | undefined {
  const earned = new Set([...savedBadges(), ...value.achievements]);
  if (playedMilestone("multiplayer")) earned.add("crew");
  if (playedMilestone("voice")) earned.add("radio");
  return encodeRoomPeerProfile({
    rating: value.rating,
    shots: value.shots === 0 ? 0 : Math.max(1, Math.min(100_000, Math.floor(value.shots / 5) * 5)),
    categories: value.details.categories ?? [],
    achievements: [...earned],
  });
}

function findSender(state: RoomState, sender: string) {
  return state.players.find(({ id }) => sender === "GS" + id || sender.startsWith("GS" + id + "("));
}

export class RatingExchange {
  private readonly profiles = new Map<string, string>();
  private readonly receivedAt = new Map<string, number>();
  private readonly received = new Map<string, string>();
  private cancelIdle?: (() => void) | undefined;
  private cancelRequest?: (() => void) | undefined;
  private readonly unlisten: () => void;
  private closed = false;
  private readonly timer = window.setInterval(() => {
    this.request();
  }, 25_000);
  private lastRequest = 0;

  constructor(
    private readonly id: string,
    private readonly room: () => RoomState | undefined,
    private readonly port: {
      request: (message: string) => void;
      reply: (message: string, recipient: string) => void;
    },
  ) {
    this.unlisten = onSupplementalBudget((ready) => {
      if (!ready) this.discard();
      else this.request();
    });
  }

  /** Stop live requests as soon as the enclosing RTChat connection closes. */
  close(): void {
    this.closed = true;
    this.unlisten();
    this.discard();
    window.clearInterval(this.timer);
    const code = this.room()?.code;
    if (code) forgetRoomRatings(code);
  }

  private lobbyOrComplete(): RoomState | undefined {
    const state = this.room();
    if (this.closed || !state || !canRunSupplemental()) return undefined;
    return state.phase === "lobby" || state.phase === "complete" ? state : undefined;
  }

  /** May be called on peer connect as well as the normal polling interval. */
  request(): void {
    if (this.cancelRequest || !this.lobbyOrComplete() || Date.now() - this.lastRequest < 1000)
      return;
    this.cancelRequest = supplementalIdle(() => {
      this.cancelRequest = undefined;
      if (!this.lobbyOrComplete()) return;
      this.lastRequest = Date.now();
      this.port.request(solicitation); // Older clients still exchange the original score frame.
      if (this.lobbyOrComplete()) this.port.request(profileRequest);
    });
  }

  private due(key: string): boolean {
    const now = Date.now();
    if (now - (this.receivedAt.get(key) ?? 0) < 10_000) return false;
    if (!this.receivedAt.has(key) && this.receivedAt.size >= maxIdentities * 4) return false;
    this.receivedAt.set(key, now);
    return true;
  }

  private reply(peer: string, recipient: string, profile: boolean): void {
    void readRatingSummary()
      .then((value) => {
        if (!value || !this.lobbyOrComplete()?.players.some(({ id }) => id === peer)) return;
        if (profile) {
          const wire = localRoomProfile(value);
          if (wire) this.port.reply(wire, recipient);
        } else {
          const sample = ownRating(value.rating, value.shots);
          if (sample) this.port.reply(encodeRating(sample), recipient);
        }
      })
      .catch(() => undefined);
  }

  private record(code: string, peerId: string, sample: RatingSample): boolean {
    const bound = this.profiles.get(peerId);
    if (bound !== undefined && bound !== sample.profile) return false;
    if (!bound && this.profiles.size >= maxIdentities) return false;
    this.profiles.set(peerId, sample.profile);
    rememberRoomRating(code, peerId, sample);
    return true;
  }

  private process(message: Frame, sender: string): RatingSample | undefined {
    const state = this.lobbyOrComplete();
    if (!state) return;
    const peer = findSender(state, sender);
    if (!peer || peer.id === this.id) return;
    if (message === "request" || message === "profile") {
      this.respond(state, peer.id, sender, message === "profile");
      return;
    }
    if (peer.spectator) return;
    return this.receiveProfileOrRating(state.code, peer.id, message);
  }

  private receiveProfileOrRating(
    code: string,
    peerId: string,
    message: RoomPeerProfile | RatingSample,
  ): RatingSample | undefined {
    if ("achievements" in message) {
      if (this.due("profile:" + peerId)) rememberRoomPeerProfile(code, peerId, message);
      return; // Never write a room profile to the anonymous grid sample.
    }
    if (this.due("sample:" + peerId) && this.record(code, peerId, message)) return message;
    return undefined;
  }

  private respond(state: RoomState, peer: string, sender: string, profile: boolean): void {
    const me = state.players.find(({ id }) => id === this.id);
    const key = (profile ? "profile-request:" : "request:") + peer;
    if (me && !me.spectator && this.due(key)) this.reply(peer, sender, profile);
  }

  private discard(): void {
    this.cancelRequest?.();
    this.cancelRequest = undefined;
    this.cancelIdle?.();
    this.cancelIdle = undefined;
    this.received.clear();
  }

  private drain(): void {
    this.cancelIdle = undefined;
    const batch = [];
    let checked = 0;
    for (const [key, raw] of this.received) {
      this.received.delete(key);
      const peer = key.slice(2);
      const message = decodeFrame(raw);
      const sample = message && this.process(message, peer);
      if (sample) batch.push({ ...sample, seen: Date.now() });
      if (++checked >= 8) break;
    }
    if (batch.length && this.lobbyOrComplete()) rememberPeerRatings(batch);
    if (this.received.size)
      this.cancelIdle = supplementalIdle(() => {
        this.drain();
      });
  }

  /** Recognize the protocol cheaply even while disabled; don't parse or queue it as a game event. */
  receive(raw: unknown, sender: string): boolean {
    const frame = classifyFrame(raw);
    if (!frame) return false;
    if (
      typeof raw === "string" &&
      raw.length <= frame.length &&
      this.lobbyOrComplete() &&
      this.received.size < 32
    ) {
      this.received.set(frame.key + sender, raw);
      this.cancelIdle ??= supplementalIdle(() => {
        this.drain();
      });
    }
    return true;
  }
}
