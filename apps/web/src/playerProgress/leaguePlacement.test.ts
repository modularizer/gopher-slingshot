/** League visual standings agree with the score list, including ties and guests. */
import { describe, expect, it } from "vitest";
import type { LeagueStanding } from "./leagueHistory";
import { placeLeaguePlayers } from "./leaguePlacement";

const standing = (id: string, rating: number, games = 3): LeagueStanding => ({
  id,
  name: id,
  costumeId: "classic",
  rating,
  games,
  provisional: games < 3,
});

describe("league placements", () => {
  it("shares tied places and reserves the three podium seats for ranked players", () => {
    const result = placeLeaguePlayers([
      standing("a", 90),
      standing("b", 78 + 1e-13),
      standing("c", 78),
      standing("d", 60),
      standing("guest", 100, 1),
    ]);
    expect(result.players.map(({ place }) => place)).toEqual([1, 2, 2, 4, undefined]);
    expect(result.leaders.map(({ id, place }) => [id, place])).toEqual([
      ["a", 1],
      ["b", 2],
      ["c", 2],
    ]);
    expect(result.leaders[0]?.costumeId).toBe("classic");
  });

  it("leaves unused seats empty rather than promoting provisional players", () => {
    expect(placeLeaguePlayers([standing("guest", 100, 2)]).leaders).toEqual([]);
    expect(placeLeaguePlayers([standing("a", 97), standing("guest", 98, 2)]).leaders).toHaveLength(
      1,
    );
  });
});
