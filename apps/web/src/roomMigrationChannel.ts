/** Direct room-peer migration messages. Validate sender, room, membership, expiry, and consent. */
import type { RoomState } from "./room";
import { senderMatches } from "./peer";
import {
  migrationDestination,
  migrationLifetimeMs,
  type MigrationFrame,
  type MigrationOffer,
} from "./roomMigrationWire";

export interface MigrationParty {
  id: string;
  name: string;
}

export interface MigrationInvitation {
  offer: MigrationOffer;
  members: MigrationParty[];
  accepted: string[];
}

type Listener = (invitation: MigrationInvitation) => void;

export class RoomMigrationChannel {
  private records = new Map<string, MigrationInvitation>();
  private listeners = new Set<Listener>();
  constructor(
    readonly localId: string,
    private readonly room: () => RoomState | undefined,
    private readonly send: (frame: MigrationFrame) => void,
  ) {}

  sourceCode(): string | undefined {
    return this.room()?.code;
  }

  members(): MigrationParty[] {
    const room = this.room();
    if (room?.phase !== "lobby" || !room.players.some((player) => player.id === this.localId))
      return [];
    return room.players.map(({ id, name }) => ({ id, name }));
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private publish(invitation: MigrationInvitation): void {
    this.records.set(invitation.offer.token, invitation);
    for (const listener of this.listeners) listener(invitation);
  }

  private current(token: string): MigrationInvitation | undefined {
    const invite = this.records.get(token);
    return invite && invite.offer.expires >= Date.now() ? invite : undefined;
  }

  invite(address: string): MigrationInvitation | undefined {
    const room = this.room();
    const members = this.members();
    const target = migrationDestination(address, location.origin, import.meta.env.BASE_URL);
    if (!room || members.length < 2 || !target || target.code === room.code) return;
    const offer: MigrationOffer = {
      type: "offer",
      token: crypto.randomUUID().replaceAll("-", ""),
      source: room.code,
      from: this.localId,
      address: target.address,
      recipients: members.filter((member) => member.id !== this.localId).map(({ id }) => id),
      expires: Date.now() + migrationLifetimeMs,
    };
    const invitation = { offer, members, accepted: [this.localId] };
    this.publish(invitation);
    this.send(offer);
    return invitation;
  }

  accept(token: string): boolean {
    const invitation = this.current(token);
    if (!invitation || this.room()?.phase !== "lobby") return false;
    if (invitation.accepted.includes(this.localId)) return false;
    if (!invitation.offer.recipients.includes(this.localId) || !this.members().length) return false;
    this.send({ type: "accept", token, source: invitation.offer.source, from: this.localId });
    this.addAccepted(invitation, this.localId);
    return true;
  }

  private addAccepted(invitation: MigrationInvitation, id: string): void {
    if (!invitation.accepted.includes(id))
      this.publish({ ...invitation, accepted: [...invitation.accepted, id] });
  }

  receive(frame: MigrationFrame, sender: string): void {
    const room = this.room();
    if (!room || frame.source !== room.code || !senderMatches(sender, frame.from)) return;
    if (frame.type === "offer") this.receiveOffer(frame);
    else {
      const invite = this.current(frame.token);
      if (
        invite?.offer.recipients.includes(frame.from) &&
        invite.members.some(({ id }) => id === frame.from)
      )
        this.addAccepted(invite, frame.from);
    }
  }

  private eligibleOffer(offer: MigrationOffer, members: MigrationParty[], now: number): boolean {
    return (
      !this.records.has(offer.token) &&
      offer.expires >= now &&
      offer.expires <= now + migrationLifetimeMs + 5_000 &&
      offer.recipients.includes(this.localId) &&
      members.some((member) => member.id === offer.from)
    );
  }

  private roomForOffer(offer: MigrationOffer, now: number): boolean {
    // One pending offer per sender, bounded to the lobby's maximum capacity.
    for (const [token, record] of this.records) {
      if (record.offer.expires < now) this.records.delete(token);
      else if (record.offer.from === offer.from) return false;
    }
    return this.records.size < 32;
  }

  private receiveOffer(offer: MigrationOffer): void {
    const members = this.members();
    const now = Date.now();
    if (!this.eligibleOffer(offer, members, now)) return;
    const target = migrationDestination(offer.address, location.origin, import.meta.env.BASE_URL);
    if (!target || target.code === offer.source || !this.roomForOffer(offer, now)) return;
    this.publish({ offer, members, accepted: [offer.from] });
  }
}
