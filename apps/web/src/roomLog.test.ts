/** The ordered event log must give every browser the same room, whatever order events arrive in. */
import {
  aimScoringRule,
  landingScoringRule,
  longRouteScoringRule,
  routeAimScoringRule,
} from "@gopher/engine";
import { describe, expect, it } from "vitest";
import {
  foldRoom,
  mergeEvents,
  nextEvent,
  type RoomEvent,
  type RoomEventBody,
  type RoomEvent as Event,
} from "./roomLog";
import type { RoundScore } from "./room";

const code = "ABCDEFGH2";
const launch = { launcherId: "toothpick", azimuthDeg: 90, elevationDeg: 30, power: 0.5 };
const scored = (playerId: string, score = 100): RoundScore => ({
  playerId,
  score,
  rawScore: score,
  missMeters: 10,
  status: "ok",
  launch,
});

/** A little in-memory network: each peer appends to the shared log it has seen so far. */
function session() {
  let log: Event[] = [];
  let clock = 1_000_000;
  return {
    get log() {
      return log;
    },
    say(peer: string, body: RoomEventBody, seen: readonly Event[] = log): Event {
      clock += 1000;
      const event = nextEvent(seen, peer, body, clock);
      log = mergeEvents(log, [event]);
      return event;
    },
    tick(ms: number): void {
      clock += ms;
    },
  };
}

function lobby() {
  const s = session();
  s.say("ann", { kind: "hello", name: "Ann", spectator: false });
  s.say("bob", { kind: "hello", name: "Bob", spectator: false });
  return s;
}

describe("room event log", () => {
  it("builds the same room however the events are delivered", () => {
    const s = lobby();
    s.say("bob", { kind: "ready", ready: true });
    s.say("ann", { kind: "start", seed: 7 });
    const forward = foldRoom(code, s.log);
    const shuffled = [...s.log].reverse();
    expect(foldRoom(code, shuffled)).toEqual(forward);
    expect(foldRoom(code, mergeEvents(shuffled.slice(2), shuffled.slice(0, 3)))).toEqual(forward);
    expect(forward?.phase).toBe("aim");
  });

  it("pins aim scoring only for a new match whose active players support it", () => {
    const mixed = lobby();
    mixed.say("ann", { kind: "hello", name: "Ann", spectator: false, aimScoring: true });
    const announcing = { kind: "start", seed: 7, scoringRule: aimScoringRule } as const;
    expect(
      foldRoom(code, [...mixed.log, nextEvent(mixed.log, "ann", announcing, 1001000)])?.scoringRule,
    ).toBeUndefined();
    mixed.say("bob", { kind: "hello", name: "Bob", spectator: false, aimScoring: true });
    expect(
      foldRoom(code, [
        ...mixed.log,
        nextEvent(mixed.log, "ann", { kind: "start", seed: 7 }, 1001001),
      ])?.scoringRule,
    ).toBeUndefined();
    mixed.say("watcher", { kind: "hello", name: "Watcher", spectator: true });
    mixed.say("ann", announcing);
    expect(foldRoom(code, mixed.log)?.scoringRule).toBe(aimScoringRule);
    expect(foldRoom(code, [...mixed.log].reverse())?.scoringRule).toBe(aimScoringRule);
  });

  it("only scores both routes for a new match when all active players can score them", () => {
    const s = session();
    const ann = { kind: "hello", name: "Ann", spectator: false, aimScoring: true } as const;
    const bob = { kind: "hello", name: "Bob", spectator: false, aimScoring: true } as const;
    const start = {
      kind: "start",
      seed: 7,
      scoringRule: aimScoringRule,
      routeScoring: true,
    } as const;
    s.say("ann", { ...ann, routeScoring: true });
    s.say("bob", bob);
    expect(foldRoom(code, [...s.log, nextEvent(s.log, "ann", start, 1001000)])?.scoringRule).toBe(
      aimScoringRule,
    );
    s.say("bob", { ...bob, routeScoring: true });
    s.say("watcher", { kind: "hello", name: "Watcher", spectator: true });
    s.say("ann", start);
    expect(foldRoom(code, [...s.log].reverse())?.scoringRule).toBe(routeAimScoringRule);
  });

  it("selects landing miss in new matches without changing earlier v3 rooms", () => {
    const s = session();
    const hello = {
      kind: "hello",
      name: "Jerry",
      spectator: false,
      aimScoring: true,
      routeScoring: true,
    } as const;
    const start = {
      kind: "start",
      seed: 7,
      scoringRule: aimScoringRule,
      routeScoring: true,
      landingScoring: true,
    } as const;
    s.say("ann", { ...hello, landingScoring: true });
    s.say("bob", hello);
    expect(foldRoom(code, [...s.log, nextEvent(s.log, "ann", start, 1001000)])?.scoringRule).toBe(
      routeAimScoringRule,
    );
    s.say("bob", { ...hello, landingScoring: true });
    s.say("ann", start);
    expect(foldRoom(code, [...s.log].reverse())?.scoringRule).toBe(landingScoringRule);
  });

  it("enables the bonus only when all active players opt into the new scoring version", () => {
    const hello = {
      kind: "hello",
      name: "Player",
      spectator: false,
      aimScoring: true,
      routeScoring: true,
      landingScoring: true,
    } as const;
    const start = {
      kind: "start",
      seed: 13,
      scoringRule: aimScoringRule,
      routeScoring: true,
      landingScoring: true,
      longRouteScoring: true,
    } as const;
    for (const updated of [false, true]) {
      const log = session();
      log.say("ann", { ...hello, longRouteScoring: true });
      log.say("bob", updated ? { ...hello, longRouteScoring: true } : hello);
      log.say("ann", start);
      expect(foldRoom(code, log.log)?.scoringRule).toBe(
        updated ? longRouteScoringRule : landingScoringRule,
      );
    }
  });

  it("drops duplicates when logs are merged twice", () => {
    const s = lobby();
    expect(mergeEvents(s.log, s.log)).toEqual(s.log);
    expect(foldRoom(code, mergeEvents(s.log, s.log))?.players).toHaveLength(2);
  });

  it("lets any player, not only the first, start the game", () => {
    const s = lobby();
    s.say("bob", { kind: "start", seed: 3 });
    expect(foldRoom(code, s.log)?.phase).toBe("aim");
  });

  it("settles simultaneous starts on the earliest one", () => {
    const s = lobby();
    const seen = [...s.log];
    const a = s.say("ann", { kind: "start", seed: 1 }, seen);
    const b = s.say("bob", { kind: "start", seed: 2 }, seen);
    const both = foldRoom(code, s.log);
    const justFirst = foldRoom(code, [...seen, a.peer < b.peer ? a : b]);
    expect(both?.targetIds).toEqual(justFirst?.targetIds);
  });

  it("lets any player change settings in the lobby", () => {
    const s = lobby();
    s.say("bob", {
      kind: "config",
      modeId: "world",
      originId: "photo-times-square",
      rounds: 3,
      blind: true,
      toleranceDegrees: 1,
      allowPlayerOrigins: false,
      compassRules: { heading: true, map: false },
    });
    const room = foldRoom(code, s.log);
    expect(room?.rounds).toBe(3);
    expect(room?.compassRules).toEqual({ heading: true, map: false });
  });

  it("ignores a shot sent in someone else's name, and a second shot from the same player", () => {
    const s = lobby();
    s.say("ann", { kind: "start", seed: 5 });
    s.say("bob", { kind: "shot", round: 0, scored: scored("ann", 9999) });
    expect(foldRoom(code, s.log)?.results).toHaveLength(0);
    s.say("bob", { kind: "shot", round: 0, scored: scored("bob", 50) });
    s.say("bob", { kind: "shot", round: 0, scored: scored("bob", 70) });
    const room = foldRoom(code, s.log);
    expect(room?.results.map((r) => r.score)).toEqual([50]);
    expect(room?.players.find((p) => p.id === "bob")?.total).toBe(50);
  });

  it("moves to the reveal when every player has shot, then on when all are ready", () => {
    const s = lobby();
    s.say("ann", { kind: "start", seed: 5 });
    s.say("ann", { kind: "shot", round: 0, scored: scored("ann") });
    s.say("bob", { kind: "shot", round: 0, scored: scored("bob") });
    expect(foldRoom(code, s.log)?.phase).toBe("reveal");
    s.say("bob", { kind: "review", round: 0, ready: true });
    expect(foldRoom(code, s.log)?.revealAdvanceAt ?? null).toBeNull();
    s.say("ann", { kind: "review", round: 0, ready: true });
    const waiting = foldRoom(code, s.log);
    expect(waiting?.revealAdvanceAt).toBeGreaterThan(0);
    s.tick(60_000);
    s.say("bob", { kind: "advance", round: 0 });
    expect(foldRoom(code, s.log)?.round).toBe(1);
    // A repeat of the same advance is harmless.
    s.say("ann", { kind: "advance", round: 0 });
    expect(foldRoom(code, s.log)?.round).toBe(1);
  });

  it("skips the podium timer only after every playing member taps Next round", () => {
    const s = lobby();
    s.say("observer", { kind: "hello", name: "Watcher", spectator: true });
    s.say("ann", { kind: "result-delays", delays: { globeSeconds: 3, podiumSeconds: 15 } });
    s.say("ann", { kind: "start", seed: 5 });
    s.say("ann", { kind: "shot", round: 0, scored: scored("ann") });
    s.say("bob", { kind: "shot", round: 0, scored: scored("bob") });
    s.say("ann", { kind: "review", round: 0, ready: true });
    s.say("bob", { kind: "review", round: 0, ready: true });
    const before = foldRoom(code, s.log)?.revealAdvanceAt;
    s.say("ann", { kind: "review", round: 0, ready: true, skip: true });
    s.say("ann", { kind: "advance", round: 0 });
    expect(foldRoom(code, s.log)).toMatchObject({ phase: "reveal", revealAdvanceAt: before });
    s.say("bob", { kind: "review", round: 0, ready: true, skip: true });
    s.say("bob", { kind: "review", round: 0, ready: false });
    s.say("bob", { kind: "advance", round: 0 });
    expect(foldRoom(code, s.log)?.phase).toBe("reveal");
    s.say("bob", { kind: "review", round: 0, ready: true, skip: true });
    const advance = s.say("bob", { kind: "advance", round: 0 });
    expect(advance.at).toBeLessThan(before ?? 0);
    expect(foldRoom(code, [...s.log].reverse())).toMatchObject({ phase: "aim", round: 1 });
  });

  it("ends a timed round when any player reports the clock ran out", () => {
    const s = lobby();
    s.say("ann", { kind: "turn-limit", seconds: 15 });
    s.say("ann", { kind: "start", seed: 5 });
    s.say("bob", { kind: "expire", round: 0 });
    expect(foldRoom(code, s.log)?.phase).toBe("aim");
    s.tick(20_000);
    s.say("bob", { kind: "expire", round: 0 });
    const room = foldRoom(code, s.log);
    expect(room?.phase).toBe("reveal");
    expect(room?.turnTimedOut).toBe(true);
  });

  it("lets the first player leave and keeps the room for the rest", () => {
    const s = lobby();
    s.say("ann", { kind: "depart" });
    const room = foldRoom(code, s.log);
    expect(room?.players.map((p) => p.id)).toEqual(["bob"]);
  });

  it("starts the room only from a player's hello, never a spectator's", () => {
    const s = session();
    s.say("watcher", { kind: "hello", name: "Watcher", spectator: true });
    expect(foldRoom(code, s.log)).toBeUndefined();
    s.say("ann", { kind: "hello", name: "Ann", spectator: false });
    expect(foldRoom(code, s.log)?.players.map((p) => p.id)).toEqual(["ann"]);
  });

  it("gives a late joiner who receives the whole log the same room as everyone", () => {
    const s = lobby();
    s.say("ann", { kind: "start", seed: 9 });
    const lateJoiner: RoomEvent[] = mergeEvents([], s.log);
    expect(foldRoom(code, lateJoiner)).toEqual(foldRoom(code, s.log));
  });
});
