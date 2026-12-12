/** A fake launch is rare and never part of a timed or connected game. */
import { describe, it, expect } from "vitest";
import { vacationRound } from "./vacationPrank";

describe("vacation round", () => {
  const games = Array.from({ length: 1024 }, (_, matchSeed) => matchSeed);
  const untimed = { rounds: 5, turnSeconds: 0, turnEndsAt: null };
  function choices(matchSeed: number) {
    return [0, 1, 2, 3, 4].filter((round) =>
      vacationRound({ ...untimed, matchSeed, round }, true, false),
    );
  }

  it("may pick a single round with deterministic outcomes in roughly one match in sixteen", () => {
    expect(games.every((seed) => choices(seed).length <= 1)).toBe(true);
    const picked = games.filter((seed) => choices(seed).length === 1);
    expect(picked.length).toBeGreaterThan(32);
    expect(picked.length).toBeLessThan(96);
    const seed = picked[0];
    if (seed === undefined) throw new Error("Expected an eligible seed");
    expect(choices(seed)).toEqual(choices(seed));
  });

  it("excludes network rooms, paired controls, and timed turns even on an eligible seed", () => {
    const seed = games.find((value) => choices(value).length > 0);
    if (seed === undefined) throw new Error("Expected an eligible seed");
    const round = choices(seed)[0];
    if (round === undefined) throw new Error("Expected an eligible round");
    const room = { ...untimed, matchSeed: seed, round };
    expect(vacationRound(room, false, false)).toBe(false);
    expect(vacationRound(room, true, true)).toBe(false);
    expect(vacationRound({ ...room, turnEndsAt: 10 }, true, false)).toBe(false);
    expect(vacationRound({ ...room, turnSeconds: 15 }, true, false)).toBe(false);
  });
});
