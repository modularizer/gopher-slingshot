/** Check the actual pacing and scene eligibility for sponsored micro-gags. */
import { expect, it } from "vitest";
import { cameoForReplay, cameoRounds } from "./cameoSchedule";

it("uses two spaced rounds in a five-round match; the first round is always clean", () => {
  const schedules = new Set<string>();
  for (let seed = 0; seed < 120; seed++) {
    const rounds = cameoRounds(5, seed);
    expect(rounds).toHaveLength(2);
    expect(rounds[0]).toBeGreaterThan(0);
    expect(rounds[1]).toBeLessThan(5);
    expect((rounds[1] ?? 0) - (rounds[0] ?? 0)).toBeGreaterThan(1);
    schedules.add(rounds.join(","));
    expect(cameoRounds(5, seed)).toEqual(rounds);
  }
  expect(schedules.size).toBeGreaterThan(1);
  expect(cameoRounds(1, 8)).toEqual([]);
  expect(cameoRounds(10, 8)).toHaveLength(4);
});

it("picks different clips for a repeated scene and a proper cameo for dig exits", () => {
  const seed = 42;
  const [first = 0, second = 0] = cameoRounds(5, seed);
  const choose = (round: number, sea: boolean) =>
    cameoForReplay(round, 5, seed, "flight", sea ? "ocean" : "forest");
  expect([choose(first, false), choose(second, false)]).toEqual(["burrow", "fizz"]);
  expect([choose(first, true), choose(second, true)]).toEqual(["sandwich", "rind"]);
  expect(cameoForReplay(first, 5, seed, "tunnel", "forest")).toBe("mint");
  expect(cameoForReplay(first, 5, seed, "tunnel", "ocean")).toBe("sandwich");
  expect(cameoForReplay(0, 5, seed, "flight", "forest")).toBeUndefined();
});
