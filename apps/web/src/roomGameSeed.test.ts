/** A room's seed belongs to the agreed lobby epoch, not the browser that presses Start. */
import { describe, expect, it } from "vitest";
import { chooseLobbyCourse, dailySeed } from "./lobbyCourse";
import { createRoom, resetRoom, startRoom } from "./room";
import { gameSeedInput, lobbyGameId, roomGameSeed } from "./roomGameSeed";
import { foldRoom, mergeEvents, nextEvent, type RoomEvent } from "./roomLog";

const code = "LOBBY234";
const epoch = 1_800_000_000_000;
const first = nextEvent([], "founder", { kind: "hello", name: "Sky", spectator: false }, epoch);
const hello = nextEvent(
  [first],
  "guest",
  { kind: "hello", name: "Ash", spectator: false },
  epoch - 50_000,
);

describe("lobby-epoch seeds", () => {
  it("takes the first admitted peer's event time, not another clock or the last join", () => {
    const lobby = foldRoom(code, [hello, first]);
    if (!lobby) throw new Error("Lobby missing");
    const founderOnly = foldRoom(code, [first]);
    if (!founderOnly) throw new Error("Lobby missing");
    const departed = nextEvent([first, hello], "founder", { kind: "depart" }, epoch + 100);
    const otherOwner = foldRoom(code, [departed, hello, first]);
    if (!otherOwner) throw new Error("Lobby missing");
    expect(lobby.lobbyOpenedAt).toBe(epoch);
    expect(otherOwner.hostId).toBe("guest");
    expect(roomGameSeed(otherOwner)).toBe(roomGameSeed(founderOnly));
  });

  it("produces the same match ID and course from the same log on both peers", () => {
    const lobby = foldRoom(code, [first, hello]);
    if (!lobby) throw new Error("Lobby missing");
    const seed = roomGameSeed(lobby);
    const start = nextEvent([first, hello], "guest", { kind: "start", seed }, epoch + 50_000);
    const peer1 = foldRoom(code, mergeEvents([first, hello], [start]));
    const peer2 = foldRoom(code, mergeEvents([hello, start], [first, hello]));
    expect(peer1?.matchId).toBe(`${code}:${epoch.toString()}:0`);
    expect(peer1?.matchSeed).toBe(seed);
    expect(peer1?.targetIds).toHaveLength(5);
    expect(peer2).toEqual(peer1);
  });

  it("uses a fresh identity for a rematch even at the same wall-clock millisecond", () => {
    const lobby = createRoom(code, "founder", "Sky", false, false, false, false, false, epoch);
    const old = startRoom(lobby, roomGameSeed(lobby), epoch);
    const nextLobby = resetRoom({ ...old, phase: "complete" }, epoch);
    expect(nextLobby.matchId).toBeUndefined();
    expect(lobbyGameId(nextLobby)).not.toBe(old.matchId);
    expect(roomGameSeed(nextLobby)).not.toBe(old.matchSeed);
  });

  it("normalizes defaults and ignores object property order; settings still change the input", () => {
    const lobby = foldRoom(code, [first]);
    if (!lobby) throw new Error("Lobby missing");
    const equivalent = {
      ...lobby,
      compassRules: { map: true, heading: true },
      placeDisplay: { origin: "full", target: "full" } as const,
      shotMode: "both" as const,
    };
    expect(gameSeedInput(equivalent)).toBe(gameSeedInput(lobby));
    expect(roomGameSeed({ ...lobby, rounds: 3, shotMode: "dig" })).not.toBe(roomGameSeed(lobby));
    expect(roomGameSeed({ ...lobby, modeId: "trivia-nature" })).not.toBe(roomGameSeed(lobby));
  });

  it("ignores a spectator hello before the first admission and keeps explicit link/daily seeds", () => {
    const spectator: RoomEvent = {
      ...first,
      at: epoch - 100,
      peer: "observer",
      body: { kind: "hello", name: "Ash", spectator: true },
    };
    const lobby = foldRoom(code, [first, spectator]);
    if (!lobby) throw new Error("Lobby missing");
    expect(lobby.lobbyOpenedAt).toBe(epoch);
    expect(roomGameSeed(lobby, 43)).toBe(43);
    const daily = chooseLobbyCourse(lobby, "world", { date: "2026-12-11", number: 1 });
    expect(roomGameSeed(daily, 43)).toBe(dailySeed(daily.dailyCourse));
  });
});
