/** Room invitations are control signals only. They cannot start a media connection. */
import { noVoiceDevices, type VoiceDevices } from "./voiceDevices";
import type { VoicePort } from "./voicePort";
import { voiceToken, type VoiceSignal } from "./voiceWire";

const inviteMs = 20_000;
const presenceMs = 10_000;
interface Invitation {
  call: string;
  caller: string;
  until: number;
  distributed: boolean;
  declined: Set<string>;
}
export interface VoiceInviteSnapshot {
  active: boolean;
  canCall: boolean;
  canSpeak: boolean;
  canListen: boolean;
  caller?: string | undefined;
}

export class VoiceInvitations {
  private readonly token = voiceToken();
  private devices = noVoiceDevices;
  private readonly peerDevices = new Map<string, { value: VoiceDevices; until: number }>();
  private advertiseAt = 0;
  private readonly activePeers = new Map<string, { token: string; until: number }>();
  private roster = new Set<string>();
  private invite: Invitation | undefined;
  private readonly handled = new Map<string, number>();
  private localJoined = false;
  private wasActive = false;
  private readonly timer: number;

  constructor(
    private readonly port: VoicePort,
    private readonly self: string,
    private readonly onChange: (snapshot: VoiceInviteSnapshot) => void,
  ) {
    this.port.receivers.add(this.receive);
    this.timer = window.setInterval(() => {
      this.tick();
    }, 1000);
  }

  setRoster(ids: readonly string[]): void {
    const roster = new Set(ids.filter((id) => id !== this.self));
    if (roster.size === this.roster.size && [...roster].every((id) => this.roster.has(id))) return;
    this.roster = roster;
    for (const id of this.activePeers.keys()) if (!this.roster.has(id)) this.activePeers.delete(id);
    for (const id of this.peerDevices.keys()) if (!this.roster.has(id)) this.peerDevices.delete(id);
    this.advertiseAt = 0;
    this.tick();
  }

  setDevices(value: VoiceDevices): void {
    this.devices = value;
    this.advertiseAt = 0;
    this.tick();
  }

  private advertise(id: string): void {
    this.port.send(id, { kind: "devices", from: this.token, ...this.devices });
  }

  private get canCall(): boolean {
    return (
      this.devices.playback &&
      [...this.peerDevices.values()].some(({ value }) => value.mic && value.playback)
    );
  }

  private get active(): boolean {
    return this.localJoined || this.activePeers.size > 0;
  }

  private broadcast(kind: "invite" | "decline", call: string): void {
    for (const id of this.roster) {
      const from = this.token;
      this.port.send(id, { kind, call, from });
    }
  }

  private report(): void {
    const active = this.active;
    if (this.wasActive && !active) this.retire();
    this.wasActive = active;
    const invite = this.invite;
    const caller =
      invite && !this.localJoined && !invite.declined.has(this.self) ? invite.caller : undefined;
    this.onChange({
      active,
      caller,
      canCall: this.canCall,
      canSpeak: this.devices.mic,
      canListen: this.devices.playback,
    });
  }

  private retire(): void {
    if (this.invite) this.handled.set(this.invite.call, Date.now() + inviteMs * 2);
    this.invite = undefined;
  }

  private tick(): void {
    const now = Date.now();
    this.tickDevices(now);
    for (const [id, info] of this.activePeers) if (info.until <= now) this.activePeers.delete(id);
    for (const [call, until] of this.handled) if (until <= now) this.handled.delete(call);
    const invite = this.invite;
    if (invite && this.hasExpired(invite, now)) this.retire();
    else if (invite) this.retry(invite);
    this.report();
  }

  private tickDevices(now: number): void {
    for (const [id, info] of this.peerDevices) if (info.until <= now) this.peerDevices.delete(id);
    if (now < this.advertiseAt) return;
    this.advertiseAt = now + 3_000;
    for (const id of this.roster) this.advertise(id);
  }

  private retry(invite: Invitation): void {
    if (
      !this.active &&
      invite.distributed &&
      invite.caller === this.self &&
      !invite.declined.has(this.self)
    )
      this.broadcast("invite", invite.call);
  }

  private hasExpired(invite: Invitation, now: number): boolean {
    if (invite.until <= now) return true;
    return (
      !this.active &&
      invite.declined.has(this.self) &&
      [...this.roster].every((id) => invite.declined.has(id))
    );
  }

  open(): void {
    if (this.localJoined || !this.canCall) return;
    this.invite = {
      call: voiceToken(),
      caller: this.self,
      until: Date.now() + inviteMs,
      distributed: !this.active,
      declined: new Set(),
    };
    if (this.invite.distributed) this.broadcast("invite", this.invite.call);
    this.report();
  }

  dismiss(): void {
    const invite = this.invite;
    if (!invite) return;
    invite.declined.add(this.self);
    if (invite.distributed) this.broadcast("decline", invite.call);
    this.tick();
  }

  setJoined(joined: boolean): void {
    this.localJoined = joined;
    if (joined) this.retire();
    this.report();
  }

  private receive = (id: string, signal: VoiceSignal): void => {
    if (!this.roster.has(id)) return;
    switch (signal.kind) {
      case "devices":
        this.receivedDevices(id, signal);
        break;
      case "join":
        this.activePeers.set(id, { token: signal.from, until: Date.now() + presenceMs });
        this.report();
        break;
      case "leave":
        if (this.activePeers.get(id)?.token === signal.from) this.activePeers.delete(id);
        this.tick();
        break;
      case "invite":
        this.receiveInvite(id, signal.call);
        break;
      case "decline":
        this.receiveDecline(id, signal.call);
        break;
    }
  };

  private receiveDecline(id: string, call: string): void {
    if (this.invite?.call === call) this.invite.declined.add(id);
    this.tick();
  }

  private receivedDevices(id: string, value: VoiceDevices): void {
    const first = !this.peerDevices.has(id);
    this.peerDevices.set(id, { value, until: Date.now() + presenceMs });
    if (first) this.advertise(id);
    this.report();
  }

  private receiveInvite(id: string, call: string): void {
    if (!this.devices.playback || this.localJoined || this.active || this.handled.has(call)) return;
    if (this.invite && this.invite.call <= call) return;
    if (this.invite) this.retire();
    this.invite = {
      call,
      caller: id,
      until: Date.now() + inviteMs,
      distributed: true,
      declined: new Set(),
    };
    this.report();
  }

  close(): void {
    window.clearInterval(this.timer);
    this.port.receivers.delete(this.receive);
  }
}
