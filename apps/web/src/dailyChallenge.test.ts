/** Daily challenges are fixed by the UTC day and number, and differ across both. */
import { describe, expect, it } from "vitest";
import {
  dailyChallenge,
  maxDailyNumber,
  utcDate,
  validDailyNumber,
  validDate,
} from "./dailyChallenge";
import { parseGame } from "./games";

describe("daily challenges", () => {
  it("gives the same course to everyone for a day and number", () => {
    expect(dailyChallenge("2026-12-05", 3)).toEqual(dailyChallenge("2026-12-05", 3));
  });

  it("changes the course with the day and with the number", () => {
    const seeds = new Set<number>();
    for (let day = 1; day <= 28; day += 1) {
      for (let number = 1; number <= 5; number += 1) {
        const date = `2026-02-${day.toString().padStart(2, "0")}`;
        seeds.add(dailyChallenge(date, number).seed);
      }
    }
    expect(seeds.size).toBe(140);
  });

  it("gives each number of one day a different collection until the pool is used", () => {
    const targets = Array.from({ length: 21 }, (_, index) => {
      return dailyChallenge("2026-12-05", index + 1).game.targets;
    });
    expect(new Set(targets).size).toBe(21);
    expect(dailyChallenge("2026-12-05", 22).game.targets).toBe(targets[0]);
  });

  it("always names a game people can play from shared city spots", () => {
    for (let number = 1; number <= 40; number += 1) {
      const { game } = dailyChallenge("2027-03-14", number);
      expect(game).toMatchObject({ origins: "cities", rounds: 5 });
      expect(parseGame(game.origins, game.targets, game.rounds)).toBeDefined();
    }
  });

  it("validates days and numbers", () => {
    expect(utcDate(new Date("2026-12-05T23:59:59Z"))).toBe("2026-12-05");
    expect(validDate("2024-02-29")).toBe(true);
    for (const bad of ["2026-02-30", "2026-13-01", "26-01-01", "2026-1-1", "", null]) {
      expect(validDate(bad), String(bad)).toBe(false);
    }
    expect(validDailyNumber(1)).toBe(true);
    expect(validDailyNumber(maxDailyNumber)).toBe(true);
    expect([0, 1.5, maxDailyNumber + 1, -1].some(validDailyNumber)).toBe(false);
  });
});
