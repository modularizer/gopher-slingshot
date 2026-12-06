/** The reveal timer is shared state, scoped to the room's current review. */
import { submitRoom } from "./roomScoring";
import { describe, expect, it } from "vitest";
import { advanceRoom, createRoom, joinRoom, revealRoom, startRoom } from "./room";
import { decodePeerMessage } from "./peerValidation";
import { configureResultDelays, podiumHoldSeconds } from "./resultDelays";
import { refreshRoomReview, setRoomReviewReady } from "./roomReview";

const start = 1800000000000;
const aiming = startRoom(createRoom("TEST", "0123456789ab", "Milo"), 0, start);
const review = revealRoom(aiming);
const soloMs = 10_000;
const duoMs = 12_000;

describe("review countdown", () => {
  it("starts once, the default podium delay after it is ready, without moving the round", () => {
    expect(setRoomReviewReady(aiming, 0, true, start)).toBe(aiming);
    expect(setRoomReviewReady(review, 1, true, start)).toBe(review);
    const scheduled = setRoomReviewReady(review, 0, true, start);
    expect(scheduled).toMatchObject({
      round: 0,
      phase: "reveal",
      revealAdvanceAt: start + soloMs,
    });
    expect(setRoomReviewReady(scheduled, 0, true, start + 2000)).toBe(scheduled);
  });

  it("pauses for a replay, restarts the full countdown, and clears on advance", () => {
    const scheduled = setRoomReviewReady(review, 0, true, start);
    const paused = setRoomReviewReady(scheduled, 0, false, start + 1000);
    expect(paused.revealAdvanceAt).toBeNull();
    const resumed = setRoomReviewReady(paused, 0, true, start + 10000);
    expect(resumed.revealAdvanceAt).toBe(start + 10000 + soloMs);
    const next = advanceRoom(resumed, start + 10000 + soloMs);
    expect(next).toMatchObject({
      phase: "aim",
      round: 1,
      revealAdvanceAt: null,
    });
    expect(setRoomReviewReady(next, 0, true, start + 16000)).toBe(next);
  });
  it("waits for the guest who actually fired, and still recovers if they leave", () => {
    const guest = "abcdefabcdef";
    const lobby = joinRoom(createRoom("TEST", "0123456789ab", "Milo"), guest, "Hazel", false);
    const active = startRoom(lobby, 0, start);
    const shot = {
      launcherId: "planet",
      azimuthDeg: 0,
      elevationDeg: -30,
      power: 1,
    };
    const revealed = revealRoom(submitRoom(active, guest, shot, 0, start + 1000));
    const waiting = setRoomReviewReady(revealed, 0, true, start + 2000);
    expect(waiting.revealAdvanceAt).toBeNull();
    expect(refreshRoomReview(waiting, start + 8000)).toBe(waiting);
    expect(setRoomReviewReady(waiting, 0, true, start + 10000, guest).revealAdvanceAt).toBe(
      start + 10000 + duoMs,
    );
    expect(refreshRoomReview(waiting, start + 62000).revealAdvanceAt).toBe(start + 62000 + duoMs);
  });

  it("counts active players only and keeps the 15-second default for larger rooms", () => {
    const solo = createRoom("TEST", "0123456789ab", "Milo");
    const watched = joinRoom(solo, "aaaaaabbbbbb", "Watcher", true);
    const duo = joinRoom(watched, "abcdefabcdef", "Hazel", false);
    const trio = joinRoom(duo, "abcdefabcdef1", "Chip", false);
    expect([solo, watched, duo, trio].map(podiumHoldSeconds)).toEqual([10, 10, 12, 15]);
  });

  it("shares the two delays and uses the chosen podium deadline", () => {
    const lobby = createRoom("TEST", "0123456789ab", "Milo");
    const configured = configureResultDelays(lobby, {
      globeSeconds: 1,
      podiumSeconds: 15,
    });
    const read = (value: object) =>
      decodePeerMessage("GS1:" + JSON.stringify({ kind: "state", value }));
    expect(read(configured)).toMatchObject({
      kind: "state",
      value: { resultDelays: { globeSeconds: 1, podiumSeconds: 15 } },
    });
    expect(
      read({
        ...configured,
        resultDelays: { globeSeconds: 1, podiumSeconds: -1 },
      }),
    ).toBeNull();
    const active = startRoom(configured, 0, start);
    expect(configureResultDelays(active, { globeSeconds: 10, podiumSeconds: 2 })).toBe(active);
    const scheduled = setRoomReviewReady(revealRoom(active), 0, true, start);
    expect(scheduled.revealAdvanceAt).toBe(start + 15000);
  });
});
