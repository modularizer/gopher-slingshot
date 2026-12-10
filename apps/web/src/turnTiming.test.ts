/** Checks timed and untimed rounds independently of rendering and host wall-clock time. */
import { submitRoom } from "./roomScoring";
import { describe, expect, it } from "vitest";
import {
  advanceRoom,
  configureRoomTurnLimit,
  createRoom,
  expireRoomTurn,
  joinRoom,
  publicRoom,
  startRoom,
} from "./room";
import { decodePeerMessage } from "./peerValidation";
import { projectTurnDeadline, remainingTurnMs, turnDeadline } from "./turnTiming";

const hostId = "0123456789ab";
const guestId = "abcdef012345";
const launch = {
  launcherId: "planet",
  azimuthDeg: 45,
  elevationDeg: -70,
  power: 1,
};
const epoch = 1_800_000_000_000;

describe("turn clocks", () => {
  it("is disabled by default and starts fresh for each timed round", () => {
    const lobby = createRoom("TEST", hostId, "Host");
    const untimed = startRoom(lobby, 0, epoch);
    expect(untimed.turnEndsAt).toBeNull();
    expect(expireRoomTurn(untimed, epoch + 1_000_000)).toBe(untimed);
    const timed = startRoom(configureRoomTurnLimit(lobby, 30), 0, epoch);
    expect(configureRoomTurnLimit(timed, 15)).toBe(timed);
    expect(timed.turnEndsAt).toBe(epoch + 30_000);
    expect(expireRoomTurn(timed, epoch + 29_999)).toBe(timed);
    const expired = expireRoomTurn(timed, epoch + 30_000);
    expect(expired).toMatchObject({
      phase: "reveal",
      turnTimedOut: true,
      results: [],
    });
    expect(expired.players[0]?.total).toBe(0);
    const next = advanceRoom(expired, epoch + 32_000);
    expect(next).toMatchObject({
      round: 1,
      phase: "aim",
      turnTimedOut: false,
      turnEndsAt: epoch + 62_000,
    });
  });

  it("keeps submitted scores and rejects packets received at the deadline", () => {
    const lobby = joinRoom(createRoom("TEST", hostId, "Host"), guestId, "Guest", false);
    const active = startRoom(configureRoomTurnLimit(lobby, 15), 2, epoch);
    const inTime = submitRoom(active, hostId, launch, 0, epoch + 14_999);
    expect(inTime.results).toHaveLength(1);
    expect(publicRoom(inTime).results).toEqual([]);
    const late = submitRoom(inTime, guestId, launch, 0, epoch + 15_000);
    expect(late).toMatchObject({
      phase: "reveal",
      turnTimedOut: true,
      results: inTime.results,
    });
    expect(late.players[1]).toMatchObject({ submitted: false, total: 0 });
    expect(submitRoom(late, guestId, launch, 0, epoch + 16_000)).toBe(late);
  });

  it("validates the peer clock and projects it to a skewed client clock", () => {
    const state = startRoom(
      configureRoomTurnLimit(createRoom("TEST", hostId, "Host"), 30),
      1,
      epoch,
    );
    const packet = (payload: unknown) => decodePeerMessage("GS1:" + JSON.stringify(payload));
    expect(packet({ kind: "state", value: state, sentAt: epoch })).toMatchObject({
      kind: "state",
      sentAt: epoch,
      value: state,
    });
    expect(packet({ kind: "state", value: { ...state, turnSeconds: 999 } })).toBeNull();
    expect(packet({ kind: "state", value: state, sentAt: "yesterday" })).toBeNull();
    const receivedAt = epoch - 43_000;
    const local = projectTurnDeadline(epoch + 30_000, 30, epoch + 5_000, receivedAt);
    expect(remainingTurnMs(local, 30, receivedAt)).toBe(25_000);
    expect(remainingTurnMs(local, 30, local + 100)).toBe(0);
  });
});

it("gives timed Trivia rounds a reading window without shortening aiming", () => {
  expect(turnDeadline(15, 1000, "trivia-nature")).toBe(26_000);
  expect(turnDeadline(15, 1000, "trivia")).toBe(26_000);
  expect(turnDeadline(15, 1000, "world-mix")).toBe(16_000);
  expect(turnDeadline(0, 1000, "trivia")).toBeNull();
});

it("uses the clue length for the reading window on timed rounds", () => {
  const short = "Which tower tilts?";
  const long =
    "Which city is home to the library whose massive domed reading room once held a rotating miniature globe above a long row of wooden desks?";
  expect(turnDeadline(15, 1000, "trivia-nature", short)).toBe(21_000);
  expect(turnDeadline(15, 1000, "trivia-nature", long)).toBeGreaterThan(21_000);
});
