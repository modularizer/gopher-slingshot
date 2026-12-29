/** Returning Home cannot reset someone else's room or an active game. */
import { describe, expect, it } from "vitest";
import { createRoom, joinRoom, type RoomState } from "./room";
import {
  canReopenFinishedLobby,
  shouldShowRecap,
  waitingInFinishedLobby,
} from "./finishedRoomLobby";

const host = "0123456789ab";
const guest = "abcdef012345";
const room = joinRoom(createRoom("SAME", host, "Milo"), guest, "Hazel", false);
const complete: RoomState = { ...room, phase: "complete", matchSerial: 1 };

describe("finished room Home", () => {
  it("allows only the finished room's playing host to reopen the same lobby", () => {
    expect(canReopenFinishedLobby(complete, host)).toBe(true);
    expect(canReopenFinishedLobby(complete, guest)).toBe(false);
    expect(canReopenFinishedLobby({ ...complete, phase: "aim" }, host)).toBe(false);
  });

  it("does not cover the enrollment/name gate of a completed-match visitor", () => {
    const visitor = "aabbccddeeff";
    expect(shouldShowRecap(complete, null, visitor)).toBe(false);
    const enrolled = joinRoom(complete, visitor, "Jamie", false);
    expect(shouldShowRecap(enrolled, null, visitor)).toBe(true);
  });

  it("keeps the same match dismissed across peer updates and shows the next match recap", () => {
    expect(shouldShowRecap(complete, null, host)).toBe(true);
    expect(waitingInFinishedLobby(complete, 1)).toBe(true);
    expect(shouldShowRecap({ ...complete, revision: complete.revision + 1 }, 1, host)).toBe(false);
    expect(waitingInFinishedLobby({ ...complete, phase: "lobby" }, 1)).toBe(false);
    expect(shouldShowRecap({ ...complete, matchSerial: 2 }, 1, host)).toBe(true);
  });
});
