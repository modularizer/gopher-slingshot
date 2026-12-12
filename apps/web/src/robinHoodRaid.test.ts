/** Real replicated standings: a raid moves points, never creates them or stalls a room. */
import { describe, expect, it } from "vitest";
import { foldRoom, mergeEvents, nextEvent, type RoomEvent, type RoomEventBody } from "./roomLog";
import { roomPodium } from "./podiumResults";
import { resetRoom, type RoundScore } from "./room";
import { decodeRoomMessage, encodeRoomMessage } from "./roomEventWire";
import { raidRunawayLeader } from "./robinHoodRaid";

const launch = { launcherId: "toothpick", azimuthDeg: 90, elevationDeg: 30, power: 0.5 };
function game(scores: number[], { legacy = false, code = "SHERWOOD", missing = false } = {}) {
  let log: RoomEvent[] = [];
  let now = 400_000;
  function say(peer: string, body: RoomEventBody) {
    log = mergeEvents(log, [nextEvent(log, peer, body, (now += 1000))]);
  }
  const players = scores.map((_, i) => "shooter" + i.toString());
  for (const id of [...players, "watcher0"]) {
    say(id, {
      kind: "hello",
      name: id,
      spectator: id === "watcher0",
      ...(id === players[1] && legacy ? {} : { robinHood: true }),
    });
  }
  say("shooter0", { kind: "start", seed: 13 });
  const shoot = (round: number) => {
    players.forEach((id, index) => {
      const score = scores[index] ?? 0;
      const scored: RoundScore = {
        playerId: id,
        score,
        rawScore: score,
        status: missing && index === 1 ? "no-shot" : "ok",
        missMeters: 10,
        launch,
      };
      say(id, { kind: "shot", round, scored });
    });
  };
  const advance = (round: number) => {
    players.forEach((id) => {
      say(id, { kind: "review", round, ready: true, skip: true });
    });
    say("shooter0", { kind: "advance", round });
  };
  shoot(0);
  const room = () => {
    const state = foldRoom(code, log);
    if (!state) throw new Error("Room log did not open its lobby");
    return state;
  };
  return { code, room, shoot, advance, history: () => log };
}

describe("Robin Hood", () => {
  it("debits the real leader once, credits each opponent, and leaves observer, shots and rankings alone", () => {
    const match = game([900, 260, 100]);
    const first = match.room();
    expect(first.robinHoodRaid).toEqual({
      round: 0,
      donor: "shooter0",
      recipients: ["shooter1", "shooter2"],
      each: 2,
    });
    expect(first.players.map((p) => p.total)).toEqual([896, 262, 102, 0]);
    expect(first.results.map((r) => [r.score, r.rawScore])).toEqual([
      [900, 900],
      [260, 260],
      [100, 100],
    ]);
    expect(roomPodium(first).before.map(({ score }) => score)).toEqual([0, 0, 0]);
    expect(roomPodium(first).after.map(({ score }) => score)).toEqual([896, 262, 102]);
    const reversed = [...match.history()].reverse();
    expect(foldRoom(match.code, mergeEvents(reversed, match.history()))).toEqual(first);
    match.advance(0);
    expect(match.room().phase).toBe("aim");
    match.shoot(1);
    expect(match.room().players.map((p) => p.total)).toEqual([1796, 522, 202, 0]);
    expect(match.room().robinHoodRaid).toEqual(first.robinHoodRaid);
    expect(resetRoom({ ...match.room(), phase: "complete" }).robinHoodRaid).toBeUndefined();
  });

  it("gives just one point for a smaller runaway lead", () => {
    expect(
      game([430, 300])
        .room()
        .players.map((p) => p.total),
    ).toEqual([429, 301, 0]);
  });

  it("skips close, tied, solo, missing-shot, old-client, and experimental-mesh scores", () => {
    expect(game([430, 340]).room().robinHoodRaid).toBeUndefined();
    expect(game([500, 500]).room().robinHoodRaid).toBeUndefined();
    expect(game([500]).room().robinHoodRaid).toBeUndefined();
    expect(game([850, 100], { legacy: true }).room().robinHoodRaid).toBeUndefined();
    expect(game([850, 100], { missing: true }).room().robinHoodRaid).toBeUndefined();
    expect(game([850, 100], { code: "MESH-SHERWOOD" }).room().robinHoodRaid).toBeUndefined();
  });

  it("enforces the relative lead threshold and caps the total transfer's effect", () => {
    expect(game([4900, 4600]).room().robinHoodRaid).toBeUndefined();
    const base = game([1000, 500]).room();
    const [player] = base.players;
    const [shot] = base.results;
    if (!player || !shot) throw new Error("Missing fixture player");
    const unraided = { ...base };
    delete unraided.robinHoodRaid;
    const crowded = {
      ...unraided,
      players: Array.from({ length: 24 }, (_, i) => ({
        ...player,
        id: "p" + i.toString(),
        total: i === 0 ? 1900 : 1400,
      })),
      results: Array.from({ length: 24 }, (_, i) => ({
        ...shot,
        playerId: "p" + i.toString(),
      })),
    };
    const result = raidRunawayLeader(crowded);
    expect(result.robinHoodRaid?.each).toBe(1);
    expect(result.players[0]?.total).toBe(1877);
    expect(result.players[1]?.total).toBe(1401);
  });

  it("preserves the optional capability in the real wire envelope", () => {
    const msg = { kind: "events", events: game([900, 100]).history() } as const;
    expect(decodeRoomMessage(encodeRoomMessage(msg))).toEqual(msg);
  });
});
