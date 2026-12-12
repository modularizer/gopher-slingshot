/** Inference must survive guests, absences and renames without inventing scores. */
import { describe, expect, it } from "vitest";
import { createRoom, type RoomPlayer } from "../room";
import type { SavedMatch } from "./matchLedger";
import {
  detectLeagues,
  leagueStandings,
  suggestLeagueForRoster,
  type LeagueMatch,
} from "./leagueHistory";

const day = 24 * 60 * 60 * 1000;
const state = createRoom("league-room", "me", "Me");
const base = state.players[0] as RoomPlayer;
const record = (key: string, night: number, ids: string[], rename = false): SavedMatch => ({
  key,
  at: night * day,
  localId: "me",
  participantIds: ids,
  state: {
    ...state,
    phase: "complete",
    players: ids.map((id, index) => ({
      ...base,
      id,
      name: rename ? id + " new" : id,
      total: index,
    })),
  },
  shots: [],
});

describe("recurring group inference", () => {
  it("finds the regular core with a missed night, changing guests, and a rename", () => {
    const records = [
      record("first", 1, ["me", "a", "b", "c", "guest1"]),
      record("second", 8, ["me", "a", "b", "c", "guest2"]),
      record("third", 15, ["me", "a", "b", "guest3"], true),
    ];
    const [league] = detectLeagues(records);
    expect(league?.coreIds).toEqual(["a", "b", "c", "me"]);
    expect(league?.matches.map(({ key }) => key)).toEqual(["third", "second", "first"]);
    expect(league?.standings.find(({ id }) => id === "a")?.name).toBe("a new");
    expect(detectLeagues([...records].reverse())[0]?.id).toBe(league?.id);
  });

  it("does not connect distinct groups through a shared night", () => {
    const first = ["me", "a", "b", "c"];
    const second = ["me", "a", "d", "e"];
    const records = [1, 2, 3].flatMap((i) => [
      record("A" + String(i), i, first),
      record("B" + String(i), i, second),
    ]);
    const bridge = record("Bridge", 4, ["me", "a", "b", "c", "d", "e"]);
    const leagues = detectLeagues([...records, bridge]);
    expect(leagues).toHaveLength(2);
    expect(leagues.map(({ matches }) => matches.map(({ key }) => key))).toEqual([
      ["A3", "A2", "A1"],
      ["B3", "B2", "B1"],
    ]);
  });

  it("rejects a single sitting, missing final totals, and draft reveals", () => {
    const roster = ["me", "a", "b"];
    const sameNight = [1, 2, 3].map((i) => record(String(i), 1, roster));
    expect(detectLeagues(sameNight)).toEqual([]);
    const [, second, third] = [1, 2, 3].map((i) => record(String(i), i, roster));
    if (!second || !third) throw new Error("Fixture missing");
    second.state.players.pop();
    third.state.phase = "reveal";
    expect(detectLeagues([...sameNight, second, third])).toEqual([]);
  });

  it("suggests an actual 4-of-5 past match, not the just-completed match", () => {
    const older = record("earlier", 1, ["me", "a", "b", "c", "d"]);
    const now = record("now", 2, ["me", "a", "b", "c", "x"]);
    expect(suggestLeagueForRoster([older, now], now.participantIds ?? [], "now")).toMatchObject({
      kind: "match",
      match: { key: "earlier" },
      shared: 4,
      currentSize: 5,
      pastSize: 5,
    });
    expect(suggestLeagueForRoster([now], now.participantIds ?? [], "now")).toBeUndefined();
    expect(suggestLeagueForRoster([older], ["me", "a", "x", "y"])).toBeUndefined();
  });

  it("includes today's completed result in an established league even with one regular absent", () => {
    const roster = ["me", "a", "b", "c", "d"];
    const prior = [1, 2, 3].map((i) => record(String(i), i, roster));
    const latest = record("current", 4, ["me", "a", "b", "c", "guest"]);
    const suggest = suggestLeagueForRoster(
      [...prior, latest],
      latest.participantIds ?? [],
      "current",
    );
    expect(suggest?.kind).toBe("league");
    if (suggest?.kind !== "league") throw new Error("league not recognized");
    expect(suggest.league.matches.map(({ key }) => key)).toEqual(["current", "3", "2", "1"]);
    expect(suggest.league.standings.find(({ id }) => id === "d")?.games).toBe(3);
    expect(suggest.league.standings.find(({ id }) => id === "guest")?.provisional).toBe(true);
  });

  it("averages only played games and makes even a perfect one-off result provisional", () => {
    const result = (key: string, records: [string, number][]): LeagueMatch => ({
      key,
      at: day,
      course: "World",
      localId: "a",
      players: records.map(([id, score]) => ({ id, name: id, score })),
    });
    const matches = [
      result("one", [
        ["a", 100],
        ["b", 100],
        ["c", 80],
      ]),
      result("two", [
        ["a", 20],
        ["b", 1],
        ["c", 5],
      ]),
      result("three", [
        ["a", 40],
        ["b", 5],
        ["c", 0],
      ]),
      result("guest", [
        ["guest", 8],
        ["b", 2],
        ["c", 0],
      ]),
    ];
    const standings = leagueStandings(matches);
    expect(standings[0]).toMatchObject({
      id: "a",
      games: 3,
      rating: (75 + 100 + 100) / 3,
      provisional: false,
    });
    expect(standings.at(-1)).toMatchObject({
      id: "guest",
      rating: 100,
      games: 1,
      provisional: true,
    });
  });
});
