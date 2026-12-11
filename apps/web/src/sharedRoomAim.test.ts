/** Treat the room's shared start as a gate, not a presentation-only timer. */
import { describe, expect, it } from "vitest";
import { decodeRoomMessage, encodeRoomMessage } from "./roomEventWire";
import { RoomClockSync } from "./roomClockSync";
import { foldRoom, nextEvent, type RoomEvent, type RoomEventBody } from "./roomLog";
import type { RoomState, RoundScore } from "./room";
import { readingBlocksLocalShot, triviaPlaybackToken, triviaSeenKey } from "./triviaIntroState";
import { projectRoomAimClock, sharedAimLeadMs, sharedAimStart } from "./roomTriviaReplay";
import { tabStorage } from "./tabStorage";

const host = "player000001";
const guest = "player000002";
const t0 = 1_800_000_000_000;
const offset = 7000;
const room = "TEST";
function active(events: RoomEvent[]): RoomState {
  const state = foldRoom(room, events);
  if (!state) throw Error("Expected a room");
  return state;
}
function send(events: RoomEvent[], player: string, body: RoomEventBody, at = t0) {
  const event = nextEvent(events, player, body, at);
  events.push(event);
  return event;
}
function start(modeId = "world", support = true) {
  const events: RoomEvent[] = [];
  send(events, host, { kind: "hello", name: "Host", spectator: false, sharedAim: true });
  send(
    events,
    guest,
    {
      kind: "hello",
      name: "Guest",
      spectator: false,
      ...(support && { sharedAim: true }),
    },
    t0 + offset,
  );
  send(events, host, {
    kind: "config",
    modeId,
    originId: "photo-times-square",
    rounds: 2,
    blind: true,
    toleranceDegrees: 1,
    allowPlayerOrigins: false,
    compassRules: { heading: true, map: true },
  });
  send(events, host, { kind: "turn-limit", seconds: 15 });
  send(events, host, { kind: "start", seed: 4, sharedAim: true });
  return events;
}

const shot: RoundScore = {
  playerId: guest,
  score: 123,
  rawScore: 123,
  status: "landed",
  missMeters: 456,
  launch: { launcherId: "classic", azimuthDeg: 23, elevationDeg: 30, power: 0.5 },
};

describe("shared aiming clock", () => {
  it("keeps mixed-version room logs compatible", () => {
    const state = active(start("world", false));
    expect(state.aimClock).toBeNull();
    expect(state.turnEndsAt).toBe(t0 + 15_000);
  });

  it("projects the full aiming allowance and rejects a fast-clock early shot", () => {
    const log = start();
    const state = active(log);
    const open = t0 + sharedAimLeadMs;
    expect(sharedAimStart(state)).toBe(open);
    expect(state.turnEndsAt).toBe(open + 15_000);
    const device = projectRoomAimClock(state, offset);
    expect(sharedAimStart(device)).toBe(open + offset);
    expect(readingBlocksLocalShot(device, open + offset - 1)).toBe(true);
    expect(readingBlocksLocalShot(device, open + offset)).toBe(false);
    const early = send(
      log,
      guest,
      { kind: "shot", round: 0, scored: shot, roundAt: open - 1 },
      open + offset - 1,
    );
    expect(decodeRoomMessage(encodeRoomMessage({ kind: "events", events: [early] }))).toEqual({
      kind: "events",
      events: [early],
    });
    send(log, guest, { kind: "shot", round: 0, scored: shot }, open + offset);
    expect(active(log).results).toEqual([]);
    send(log, guest, { kind: "shot", round: 0, scored: shot, roundAt: open }, open + offset);
    expect(active(log).results).toEqual([shot]);
  });

  it("does not let late packets or foreign-clock timer reports move the projected opening", () => {
    const log = start();
    const state = active(log);
    const clocks = new RoomClockSync();
    const authorStart = log.at(-1);
    if (!authorStart) throw Error("Missing the start event");
    // The receiver is +7 s ahead and sees this packet after 12 ms of one-way delay.
    clocks.observed(authorStart, t0 + offset + 12);
    const newer = send(log, host, { kind: "ready", ready: true }, t0 + 400);
    clocks.observed(newer, t0 + 400 + offset + 640);
    const timer = send(log, host, { kind: "expire", round: 0 }, t0 + 20_000 + offset);
    clocks.observed(timer, t0 + 20_000 + offset);
    const replay = send(
      log,
      host,
      { kind: "trivia-replay", round: 0, replay: 0 },
      t0 + 25_000 + offset,
    );
    clocks.observed(replay, t0 + 25_000 + offset);
    expect(clocks.round(state, log)).toBe(offset + 12);
    expect(sharedAimStart(projectRoomAimClock(state, clocks.round(state, log)))).toBe(
      t0 + sharedAimLeadMs + offset + 12,
    );
  });

  it("ignores local Trivia skips and moves both the opening and expiry with shared replay", () => {
    const log = start("trivia-mixed");
    const first = active(log);
    const end = sharedAimStart(first);
    if (!end) throw Error("Missing a shared Trivia deadline");
    try {
      tabStorage.setItem(triviaSeenKey, triviaPlaybackToken(first));
      expect(readingBlocksLocalShot(first, end - 1)).toBe(true);
      send(log, guest, { kind: "trivia-replay", round: 0, replay: 0 }, end - 1000);
      const replayed = active(log);
      const next = sharedAimStart(replayed);
      if (!next) throw Error("Missing the replay deadline");
      expect(next).toBeGreaterThan(end);
      expect(replayed.turnEndsAt).toBe(next + 15_000);
      expect(readingBlocksLocalShot(replayed, end)).toBe(true);
      expect(readingBlocksLocalShot(replayed, next)).toBe(false);
    } finally {
      tabStorage.removeItem(triviaSeenKey);
    }
  });

  it("keeps review votes in their clock and uses the round starter’s clock for round two", () => {
    const log = start();
    const fireAt = t0 + 5000;
    send(
      log,
      host,
      { kind: "shot", round: 0, scored: { ...shot, playerId: host }, roundAt: fireAt },
      fireAt,
    );
    send(log, guest, { kind: "shot", round: 0, scored: shot, roundAt: fireAt }, fireAt + offset);
    send(log, guest, { kind: "review", round: 0, ready: true, skip: true }, fireAt + 2000 + offset);
    send(log, host, { kind: "review", round: 0, ready: true, skip: true }, fireAt + 2000);
    const enacted = fireAt + 2500;
    const advance = send(
      log,
      guest,
      { kind: "advance", round: 0, sharedAim: true, aimAt: enacted + offset },
      enacted,
    );
    const next = active(log);
    expect(next.round).toBe(1);
    expect(next.aimClock).toEqual({ peer: guest, opensAt: enacted + offset + sharedAimLeadMs });
    const clocks = new RoomClockSync();
    clocks.observed(advance, enacted);
    // A stale or duplicate advance from another peer must not change the accepted clock.
    send(
      log,
      host,
      { kind: "advance", round: 0, sharedAim: true, aimAt: enacted + 300 },
      enacted + 300,
    );
    const roundOffset = clocks.round(next, log);
    expect(roundOffset).toBe(-offset);
    expect(sharedAimStart(projectRoomAimClock(next, roundOffset))).toBe(enacted + sharedAimLeadMs);
  });
});
