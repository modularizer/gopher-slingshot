/** A voice invitation never opens a media session without an acceptance. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { VoiceInvitations, type VoiceInviteSnapshot } from "./voiceInvitations";
import { VoicePort } from "./voicePort";

const ids = ["000000000001", "000000000002", "000000000003"] as const;
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function room() {
  vi.useFakeTimers();
  vi.stubGlobal("window", { setInterval, clearInterval });
  const ports = new Map(ids.map((id) => [id, new VoicePort()] as const));
  const members = ids.map((id) => {
    const port = ports.get(id);
    if (!port) throw new Error("Missing fixture participant");
    port.bind((target, message) => {
      ports.get(target as typeof id)?.receive(id, message);
    });
    let snapshot: VoiceInviteSnapshot = {
      active: false,
      canCall: false,
      canSpeak: false,
      canListen: false,
    };
    const invitations = new VoiceInvitations(port, id, (value) => {
      snapshot = value;
    });
    return { id, port, invitations, snapshot: () => snapshot };
  });
  if (!members[0] || !members[1] || !members[2]) throw new Error("Expected three participants");
  for (const member of members) member.invitations.setRoster(ids);
  for (const member of members) member.invitations.setDevices({ mic: true, playback: true });
  return [members[0], members[1], members[2]] as const;
}

describe("opt-in room call invitations", () => {
  it("starts off, sends an invite to the room and stops if everyone dismisses", () => {
    const members = room();
    const [host] = members;
    for (const member of members) expect(member.snapshot().active).toBe(false);
    host.invitations.open();
    for (const member of members) expect(member.snapshot().caller).toBe(host.id);
    for (const member of members) member.invitations.dismiss();
    vi.advanceTimersByTime(2000);
    for (const member of members) {
      expect(member.snapshot()).toMatchObject({ active: false, caller: undefined });
      member.invitations.close();
    }
  });

  it("does not start calls when the other members only have playback", () => {
    const [host, a, b] = room();
    a.invitations.setDevices({ mic: false, playback: true });
    b.invitations.setDevices({ mic: false, playback: true });
    expect(host.snapshot().canCall).toBe(false);
    host.invitations.open();
    expect(host.snapshot().caller).toBeUndefined();
    a.invitations.setDevices({ mic: true, playback: true });
    expect(host.snapshot().canCall).toBe(true);
    host.invitations.open();
    expect(b.snapshot().caller).toBe(host.id);
    for (const member of [host, a, b]) member.invitations.close();
  });

  it("keeps the call joinable after dismiss when another player accepts", () => {
    const [host, guest, listener] = room();
    host.invitations.open();
    listener.invitations.dismiss();
    guest.invitations.setJoined(true);
    guest.port.send(listener.id, { kind: "join", from: "2".repeat(24) });
    expect(listener.snapshot()).toMatchObject({ active: true, caller: undefined });
    listener.invitations.open();
    expect(listener.snapshot()).toMatchObject({ active: true, caller: listener.id });
    guest.port.send(listener.id, { kind: "leave", from: "2".repeat(24) });
    expect(listener.snapshot().active).toBe(false);
    for (const member of [host, guest, listener]) member.invitations.close();
  });
});
