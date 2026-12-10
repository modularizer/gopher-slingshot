/** Both clients derive the same replay clock and keep the full aiming allowance. */
import { describe, expect, it } from "vitest";
import { decodeRoomMessage, encodeRoomMessage } from "./roomEventWire";
import { configureRoomTurnLimit, createRoom, joinRoom, startRoom } from "./room";
import { foldRoom, mergeEvents, nextEvent } from "./roomLog";
import { replayRoomTrivia, triviaPlaybackEnd } from "./roomTriviaReplay";
import { tabStorage } from "./tabStorage";
import { readingBlocksLocalShot, triviaPlaybackToken, triviaSeenKey } from "./triviaIntroState";

const startAt = 1_800_000_000_000;
const host = "player000001";
const guest = "player000002";
const watcher = "player000003";

function present<T>(value: T | null | undefined): T {
  if (value == null) throw new Error("Missing expected Trivia state");
  return value;
}

function lobby() {
  return joinRoom(
    joinRoom(
      { ...createRoom("TEST", host, "Host"), modeId: "trivia-nature" },
      guest,
      "Guest",
      false,
    ),
    watcher,
    "Watcher",
    true,
  );
}

describe("Trivia replay", () => {
  it("uses the last two seconds and keeps the full aiming allowance", () => {
    const active = startRoom(configureRoomTurnLimit(lobby(), 15), 2, startAt);
    const first = present(active.triviaPlayback);
    const end = triviaPlaybackEnd(first);
    expect(active.turnEndsAt).toBe(end + 15_000);
    expect(replayRoomTrivia(active, guest, 0, 0, end - 2_001)).toBe(active);
    expect(replayRoomTrivia(active, guest, 0, 0, end)).toBe(active);
    expect(replayRoomTrivia(active, watcher, 0, 0, end - 1_600)).toBe(active);
    expect(replayRoomTrivia(active, guest, 1, 0, end - 1_600)).toBe(active);
    const shot = { ...active, firstShotAt: end - 1_700 };
    expect(replayRoomTrivia(shot, guest, 0, 0, end - 1_600)).toBe(shot);
    const replay = replayRoomTrivia(active, guest, 0, 0, end - 1_600);
    expect(replay.triviaPlayback).toMatchObject({ durationMs: first.durationMs, replay: 1 });
    expect(replay.turnEndsAt).toBe(triviaPlaybackEnd(present(replay.triviaPlayback)) + 15_000);
    expect(replayRoomTrivia(replay, host, 0, 0, end - 1_600)).toBe(replay);
  });

  it("reopens the clue for players who skipped ahead and blocks controller shots", () => {
    const active = startRoom(lobby(), 2, startAt);
    const end = triviaPlaybackEnd(present(active.triviaPlayback));
    try {
      expect(readingBlocksLocalShot(active, end - 1000)).toBe(true);
      tabStorage.setItem(triviaSeenKey, triviaPlaybackToken(active));
      expect(readingBlocksLocalShot(active, end - 1000)).toBe(false);
      const replay = replayRoomTrivia(active, guest, 0, 0, end - 1000);
      expect(readingBlocksLocalShot(replay, end)).toBe(true);
      expect(
        readingBlocksLocalShot(replay, triviaPlaybackEnd(present(replay.triviaPlayback))),
      ).toBe(false);
    } finally {
      tabStorage.removeItem(triviaSeenKey);
    }
  });

  it("converges on one replay when two players click in the same grace window", () => {
    const say = (peer: string, body: Parameters<typeof nextEvent>[2], at = startAt) =>
      nextEvent(log, peer, body, at);
    const log: ReturnType<typeof nextEvent>[] = [];
    log.push(say(host, { kind: "hello", name: "Host", spectator: false }));
    log.push(say(guest, { kind: "hello", name: "Guest", spectator: false }));
    log.push(
      say(host, {
        kind: "config",
        modeId: "trivia-nature",
        originId: "photo-times-square",
        rounds: 2,
        blind: true,
        toleranceDegrees: 1,
        allowPlayerOrigins: false,
        compassRules: { heading: true, map: false },
      }),
    );
    log.push(say(host, { kind: "start", seed: 2 }));
    const active = present(foldRoom("TEST", log));
    const at = triviaPlaybackEnd(present(active.triviaPlayback)) - 1_600;
    const a = say(host, { kind: "trivia-replay", round: 0, replay: 0 }, at);
    const b = say(guest, { kind: "trivia-replay", round: 0, replay: 0 }, at);
    const wire = encodeRoomMessage({ kind: "events", events: [b] });
    expect(decodeRoomMessage(wire)).toEqual({ kind: "events", events: [b] });
    const first = foldRoom("TEST", mergeEvents([...log, a], [b]));
    const second = foldRoom("TEST", mergeEvents([...log, b], [a]));
    expect(first).toEqual(second);
    expect(first).toMatchObject({ triviaPlayback: { replay: 1 }, turnEndsAt: null });
  });
});
