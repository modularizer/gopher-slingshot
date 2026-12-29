/** Only the authenticated old-room peer can issue an invitation or accept its target. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoom, joinRoom } from "./room";
import { RoomMigrationChannel, type MigrationInvitation } from "./roomMigrationChannel";
import { decodeRoomMessage, encodeRoomMessage } from "./roomEventWire";
import {
  migrationDestination,
  migrationLifetimeMs,
  type MigrationFrame,
} from "./roomMigrationWire";

const alice = "aaaaaaaaaaaa";
const bob = "bbbbbbbbbbbb";
const carol = "cccccccccccc";
const outsider = "dddddddddddd";
const address = "/cities/world/5/easy/TARGET";

describe("lobby migration invites", () => {
  beforeEach(() => {
    vi.stubGlobal("location", { origin: "https://game.example" });
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  function peers() {
    let room = createRoom("OLDROOM", alice, "Alice");
    room = joinRoom(room, bob, "Bob", false);
    room = joinRoom(room, carol, "Carol", false);
    const sent: MigrationFrame[] = [];
    const host = new RoomMigrationChannel(
      alice,
      () => room,
      (frame) => {
        sent.push(frame);
      },
    );
    const guest = new RoomMigrationChannel(
      bob,
      () => room,
      (frame) => {
        sent.push(frame);
      },
    );
    const observed: MigrationInvitation[] = [];
    guest.subscribe((event) => {
      observed.push(event);
    });
    return { host, guest, sent, observed };
  }
  it("rejects arbitrary URLs and only invites exact same-origin multiplayer rooms", () => {
    expect(migrationDestination(address, location.origin, "/")?.code).toBe("TARGET");
    expect(migrationDestination("//evil.example/TARGET", location.origin, "/")).toBeUndefined();
    expect(migrationDestination(address + "?solo=1", location.origin, "/")).toBeUndefined();
    expect(
      migrationDestination(address + "#controller=secret", location.origin, "/"),
    ).toBeUndefined();
    expect(migrationDestination(address + "?watch=1", location.origin, "/")).toBeUndefined();
  });
  it("requires a direct member's offer and accepts only once for the invited peer", () => {
    const { host, guest, sent, observed } = peers();
    const invite = host.invite(address)?.offer;
    if (!invite) throw new Error("No invitation");
    const wire = encodeRoomMessage({ kind: "migration", frame: invite });
    expect(decodeRoomMessage(wire)).toEqual({ kind: "migration", frame: invite });
    guest.receive(invite, "GS" + outsider);
    guest.receive({ ...invite, source: "OTHERROOM" }, "GS" + alice);
    expect(observed).toHaveLength(0);
    guest.receive(invite, "GS" + alice);
    guest.receive(invite, "GS" + alice);
    expect(observed).toHaveLength(1);
    expect(guest.accept(invite.token)).toBe(true);
    const ack = sent.at(-1);
    if (!ack) throw new Error("No acknowledgement");
    const hostUpdates: MigrationInvitation[] = [];
    host.subscribe((event) => {
      hostUpdates.push(event);
    });
    host.receive({ ...ack, from: outsider }, "GS" + outsider);
    host.receive(ack, "GS" + outsider);
    expect(hostUpdates).toHaveLength(0);
    host.receive(ack, "GS" + bob);
    host.receive(ack, "GS" + bob);
    expect(hostUpdates).toHaveLength(1);
    expect(hostUpdates[0]?.accepted).toEqual([alice, bob]);
  });
  it("rejects expired invites, replayed tokens and nonrecipients", () => {
    const { host, guest, observed } = peers();
    const invite = host.invite(address)?.offer;
    if (!invite) throw new Error("No invitation");
    guest.receive({ ...invite, recipients: [carol] }, "GS" + alice);
    expect(observed).toHaveLength(0);
    vi.setSystemTime(10_000 + migrationLifetimeMs + 1);
    guest.receive(invite, "GS" + alice);
    expect(observed).toHaveLength(0);
    expect(guest.accept(invite.token)).toBe(false);
  });
});
