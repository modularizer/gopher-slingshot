/** Chat tests cover the wire boundary, session scoping, replay and resource limits. */
import { describe, expect, it, vi } from "vitest";
import { chatAge } from "./chatTime";
import type { ReceivedReaction } from "./reactionWire";
import type { RoomState } from "../room";
import { createRoom } from "../room";
import { acceptChatEntry, chatCapacity, listenToRoomChat, sendRoomChat } from "./textPort";
import { attachTextChat } from "./textTransport";
import { chatCooldownMs, decodeChat, encodeChat, maxChatLength, type ChatEntry } from "./textWire";

const own = "111111111111";
const guest = "222222222222";
const outsider = "333333333333";
const line = { id: "ab".repeat(12), text: "Hello 🐿️" };

describe("room text chat", () => {
  it("formats local receipt age in seconds, minutes, hours and days", () => {
    expect(chatAge(5000, 0)).toBe("Just now");
    expect(chatAge(0, 12_000)).toBe("12s ago");
    expect(chatAge(0, 180_000)).toBe("3m ago");
    expect(chatAge(0, 7_200_000)).toBe("2h ago");
    expect(chatAge(0, 172_800_000)).toBe("2d ago");
    expect(chatAge(0, 180_000, true)).toBe("3 minutes ago");
  });
  it("validates bounded plain text without treating names or markup as authority", () => {
    expect(decodeChat(encodeChat(line))).toEqual(line);
    expect(decodeChat(encodeChat({ ...line, text: "<b>hey</b>\nthere\u202e" }))?.text).toBe(
      "<b>hey</b> there",
    );
    expect(
      decodeChat(encodeChat({ ...line, text: "x".repeat(maxChatLength + 1) })),
    ).toBeUndefined();
    expect(decodeChat(encodeChat({ ...line, text: " \t\n " }))).toBeUndefined();
    expect(decodeChat(encodeChat({ ...line, id: "none" }))).toBeUndefined();
    expect(decodeChat("GST1:{not JSON")).toBeUndefined();
  });

  it("sends only to room members, verifies incoming authors, and detaches", () => {
    let room: RoomState | undefined = createRoom("TXT", own, "Host");
    const host = room.players[0];
    if (!host) throw new Error("Host missing");
    room = { ...room, players: [host, { ...host, id: guest, name: "Guest" }] };
    const accept = vi.fn<(entry: ChatEntry | ReceivedReaction) => void>();
    const otherRoom = vi.fn();
    const send = vi.fn(() => true);
    const stop = listenToRoomChat("TXT", own, accept);
    const stopOther = listenToRoomChat("OTHER", own, otherRoom);
    const transport = attachTextChat("TXT", own, () => room, {
      peers: () => ["GS" + own, "GS" + guest, "GS" + outsider, "wrong"],
      send,
    });
    expect(sendRoomChat("TXT", own, line)).toBe(1);
    expect(send).toHaveBeenCalledExactlyOnceWith(encodeChat(line), "GS" + guest);
    expect(transport.receive(encodeChat(line), "GS" + outsider)).toBe(true);
    expect(transport.receive(encodeChat(line), "GS" + own)).toBe(true);
    expect(transport.receive(encodeChat(line), "GS" + guest)).toBe(true);
    expect(accept).toHaveBeenCalledTimes(1);
    expect(accept.mock.calls[0]?.[0]).toMatchObject({
      ...line,
      peer: guest,
      author: { name: "Guest", costumeId: "pilot", spectator: false },
    });
    expect(otherRoom).not.toHaveBeenCalled();
    room = undefined;
    expect(sendRoomChat("TXT", own, line)).toBe(0);
    expect(transport.receive("GSV1:{}", "GS" + guest)).toBe(false);
    transport.close();
    expect(sendRoomChat("TXT", own, line)).toBe(0);
    stop();
    stopOther();
  });

  it("bounds history, suppresses repeated ids and rate limits a sender independently", () => {
    const times = new Map<string, number>();
    const entry = { ...line, peer: guest, atMs: 0, author: { name: "Guest", spectator: false } };
    const first = acceptChatEntry([], times, entry, 0) ?? [];
    expect(first).toEqual([entry]);
    expect(
      acceptChatEntry(first, times, { ...entry, id: "new" }, chatCooldownMs - 1),
    ).toBeUndefined();
    expect(acceptChatEntry(first, times, entry, chatCooldownMs)).toBeUndefined();
    const other = { ...entry, peer: own };
    expect(acceptChatEntry(first, times, other, 1)).toEqual([entry, other]);
    let messages = first;
    for (let i = 1; i <= chatCapacity + 5; i++)
      messages = acceptChatEntry(messages, times, { ...entry, peer: String(i) }, 2) ?? messages;
    expect([messages.length, times.size]).toEqual([chatCapacity, chatCapacity]);
  });
});
