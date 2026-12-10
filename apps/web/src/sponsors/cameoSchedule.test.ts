/** Check pacing, distinct choices and presentation-only terrain eligibility. */
import { expect, it } from "vitest";
import {
  availableReplayCameos,
  cameoForReplay,
  cameoRounds,
  journeyRounds,
  tunnelCameos,
} from "./cameoSchedule";
import { AIR_CAMEOS } from "./apex/apexGagTiming";
import { journeyCameoInMatch, rememberReplayCameo, replayCameoInMatch } from "./replayCameoHistory";

it("plans three of five rounds, keeps the opening quiet, and never stacks three", () => {
  const schedules = new Set<string>();
  for (let seed = 0; seed < 120; seed++) {
    for (let length = 2; length <= 10; length++) {
      const rounds = cameoRounds(length, seed);
      expect(rounds).toHaveLength(Math.round((3 * length) / 5));
      expect(rounds[0]).toBeGreaterThan(0);
      expect(rounds.at(-1)).toBeLessThan(length);
      expect(rounds.some((round) => rounds.includes(round + 1) && rounds.includes(round + 2))).toBe(
        false,
      );
      expect(cameoRounds(length, seed)).toEqual(rounds);
    }
    schedules.add(cameoRounds(5, seed).join(","));
  }
  expect(schedules.size).toBeGreaterThan(1);
  expect(cameoRounds(1, 8)).toEqual([]);
  expect(cameoRounds(Infinity, 8)).toEqual([]);
});

it("fills three scheduled rounds when three candidates fit, without repeating", () => {
  const seed = 42;
  const pool = ["one", "two", "three"] as const;
  const used: string[] = [];
  const slots = cameoRounds(5, seed);
  for (const round of slots) {
    const id = cameoForReplay(round, 5, seed, pool, used);
    expect(id).toBeDefined();
    if (id) used.push(id);
  }
  expect(new Set(used).size).toBe(3);
  expect(cameoForReplay(0, 5, seed, pool, [])).toBeUndefined();
  expect(cameoForReplay(slots[0] ?? 0, 5, seed, pool, used)).toBeUndefined();
});

it("shares terrain-specific endings and reserves underground gags for digs", () => {
  expect(availableReplayCameos("tunnel", "ocean")).toEqual([
    "sandwich",
    "rind",
    "ufo-rescue",
    "whale-express",
    "yellow-submarine",
    ...tunnelCameos,
  ]);
  expect(availableReplayCameos("tunnel", "forest")).toEqual([
    "mint",
    "anthill",
    "blackberry",
    ...tunnelCameos,
  ]);
  expect(availableReplayCameos("tunnel", "snow")).toContain("ski-school");
  expect(availableReplayCameos("tunnel", "open")).toEqual(["mint", ...tunnelCameos]);
  expect(availableReplayCameos("flight", "forest")).toEqual([
    "burrow",
    "fizz",
    ...AIR_CAMEOS,
    "anthill",
    "blackberry",
  ]);
});

it("shows three distinct gags in an all-dig match even on open terrain", () => {
  const seed = 42;
  const pool = availableReplayCameos("tunnel", "open");
  const used: string[] = [];
  for (const round of cameoRounds(5, seed)) {
    const id = cameoForReplay(round, 5, seed, pool, used);
    if (id) used.push(id);
  }
  expect(used.sort()).toEqual(["mint", ...tunnelCameos].sort());
});

it("remembers each match's local choices and gives a new match fresh candidates", () => {
  const seed = 59;
  const [first = 0, second = 0, third = 0] = cameoRounds(5, seed);
  const pool = ["wave"] as const;
  expect(replayCameoInMatch(19, first, 5, seed, pool)).toBe("wave");
  rememberReplayCameo(19, first, "wave");
  expect(replayCameoInMatch(19, first, 5, seed, pool)).toBe("wave");
  expect(replayCameoInMatch(19, second, 5, seed, pool)).toBeUndefined();
  rememberReplayCameo(19, second, "other");
  expect(replayCameoInMatch(19, third, 5, seed, ["other"])).toBeUndefined();
  expect(replayCameoInMatch(20, second, 5, seed, pool)).toBe("wave");
});

it("adds four journey slots without consuming the original five-round landing chances", () => {
  const match = 77912;
  const seed = 42;
  const original = Array.from({ length: 5 }, (_, round) =>
    replayCameoInMatch(match, round, 5, seed, ["anthill", "blackberry"]),
  );
  const used: string[] = [];
  for (const round of journeyRounds(5, seed)) {
    const id = journeyCameoInMatch(match, round, 5, seed, tunnelCameos);
    expect(id).toBeDefined();
    if (id) {
      expect(id).not.toBe(used.at(-1));
      used.push(id);
      rememberReplayCameo(match, round, id, "journey");
    }
  }
  expect(used).toHaveLength(4);
  expect(journeyRounds(1, seed)).toEqual([0]);
  expect(
    Array.from({ length: 5 }, (_, round) =>
      replayCameoInMatch(match, round, 5, seed, ["anthill", "blackberry"]),
    ),
  ).toEqual(original);
});
