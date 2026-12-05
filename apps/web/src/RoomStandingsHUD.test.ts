/** Rankings preserve ties and show observers without taking a competitive place. */
import { describe, expect, it } from "vitest";
import { createRoom, publicRoom, type RoomPlayer, type RoomState } from "./room";
import { rankPlayers } from "./RoomStandingsHUD";

const player = (id: string, total: number, spectator = false): RoomPlayer => ({
  id,
  name: id,
  total,
  spectator,
  ready: false,
  watchOnly: spectator,
  submitted: false,
});

describe("room standings", () => {
  it("uses competition ranks and keeps an observing player's points", () => {
    const players = [
      player("host", 400),
      player("spectator", 800, true),
      player("guest", 1200),
      player("guest2", 1200),
    ];
    expect(rankPlayers(players).map((row) => [row.player.id, row.place, row.player.total])).toEqual(
      [
        ["guest", 1, 1200],
        ["guest2", 1, 1200],
        ["host", 3, 400],
        ["spectator", undefined, 800],
      ],
    );
    expect(players[0]?.id).toBe("host");
  });

  it("ranks public totals while blind shots are still outstanding", () => {
    const state: RoomState = {
      ...createRoom("RANKTEST", "host", "Host"),
      phase: "aim",
      players: [player("host", 5200), player("guest", 4000)],
      results: [
        {
          playerId: "host",
          score: 3000,
          rawScore: 3000,
          missMeters: 500,
          status: "landed",
          launch: {
            launcherId: "planet",
            azimuthDeg: 0,
            elevationDeg: 38,
            power: 0.5,
          },
        },
      ],
    };
    expect(
      rankPlayers(publicRoom(state).players).map((row) => [row.player.id, row.player.total]),
    ).toEqual([
      ["guest", 4000],
      ["host", 2200],
    ]);
    expect(rankPlayers(publicRoom({ ...state, phase: "reveal" }).players)[0]?.player.id).toBe(
      "host",
    );
  });
});
