/** Geographic variety should not silently change existing seeds or peer events. */
import { surfaceDistanceMeters } from "@gopher/engine";
import { expect, it, vi } from "vitest";
import { coordinateOrigin, resolveOrigin } from "./launchOrigins";
import { chooseLobbyCourse, dailySeed } from "./lobbyCourse";
import { configureRoom, createRoom, startRoom } from "./room";
import { matchPlan, type MatchPlan } from "./roomCoursePlan";
import { randomizedCourseSeed, varietySamples } from "./roomCourseVariety";
import { roomGameSeed } from "./roomGameSeed";
import { lobbyAutomation } from "./roomLobbyAutomation";

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("Missing fixture");
  return value;
}
const distance = (a: string, b: string) =>
  surfaceDistanceMeters(required(resolveOrigin(a)).point, required(resolveOrigin(b)).point);
const world = () =>
  configureRoom(createRoom("PRIVATE", "host", "Host"), "world", "london", 5, false);

function poorVariety(plan: MatchPlan) {
  const nearbyRounds = plan.targetIds.filter(
    (target, index) => distance(required(plan.originIds[index]), target) < 1_000_000,
  ).length;
  const nearbyTargets = plan.targetIds.reduce(
    (total, target, index) =>
      total +
      plan.targetIds.slice(0, index).filter((prior) => distance(prior, target) < 800_000).length,
    0,
  );
  return { nearbyRounds, nearbyTargets };
}

it("makes nearby rounds and target clusters substantially rarer in randomized world matches", () => {
  const state = world();
  const baseline = { nearbyRounds: 0, nearbyTargets: 0 };
  const varied = { nearbyRounds: 0, nearbyTargets: 0 };
  for (let entropy = 0; entropy < 48; entropy += 1) {
    const old = poorVariety(required(matchPlan(state, entropy)));
    const fresh = poorVariety(required(matchPlan(state, randomizedCourseSeed(state, entropy))));
    for (const key of ["nearbyRounds", "nearbyTargets"] as const) {
      baseline[key] += old[key];
      varied[key] += fresh[key];
    }
  }
  expect(baseline.nearbyRounds).toBeGreaterThan(5);
  expect(baseline.nearbyTargets).toBeGreaterThan(5);
  expect(varied.nearbyRounds).toBeLessThan(baseline.nearbyRounds / 4);
  expect(varied.nearbyTargets).toBeLessThan(baseline.nearbyTargets / 4);
});

it("keeps a short England round possible and replayable from its original seed", () => {
  const state = world();
  const seed = Array.from({ length: 1000 }, (_, index) => index).find((candidate) => {
    const target = matchPlan(state, candidate)?.targetIds[0];
    return target !== undefined && distance("london", target) < 500_000;
  });
  expect(seed).toBeDefined();
  const unrestricted = randomizedCourseSeed(state, required(seed), () => 0.001);
  expect(unrestricted).toBe(seed);
  expect(startRoom(state, unrestricted)).toMatchObject({
    matchSeed: seed,
    originId: "london",
    targetIds: required(matchPlan(state, required(seed))).targetIds,
  });
});

it("can avoid short shots from a solo personal origin without putting it in the room plan", () => {
  const state = { ...world(), originId: "photo-times-square" };
  const origin = required(coordinateOrigin("gps", required(resolveOrigin("london")).point));
  const seed = randomizedCourseSeed(state, 21, undefined, origin.id);
  const replay = startRoom(state, seed);
  expect(JSON.stringify(replay)).not.toContain(origin.id);
  expect(replay.targetIds.every((id) => distance("london", id) >= 800_000)).toBe(true);
});

it("retains daily, local, custom and everyone's-locations courses", () => {
  const state = world();
  const daily = chooseLobbyCourse(state, "world", { date: "2026-12-05", number: 1 });
  const noRandom = vi.fn(() => 0.6);
  expect(randomizedCourseSeed(daily, 123, noRandom)).toBe(dailySeed(daily.dailyCourse));
  for (const overrides of [
    { modeId: "each-london" },
    { modeId: "stadiums" },
    { modeId: "custom-prescribed-list" },
    { originId: "cs:local-set" },
  ]) {
    expect(randomizedCourseSeed({ ...state, ...overrides }, 123, noRandom)).toBe(123);
  }
  expect(noRandom).not.toHaveBeenCalled();
});

it("bounds the search even when ten rounds require repeats from a six-place course", () => {
  const state = configureRoom(world(), "wonders", "london", 10, false);
  const noVariety = vi.fn(() => 0.5);
  const chosen = randomizedCourseSeed(state, 123, noVariety);
  expect(noVariety).toHaveBeenCalledTimes(varietySamples + 1);
  expect(matchPlan(state, chosen)?.targetIds).toHaveLength(10);
});

it("auto-starts a handed-off game with a seed that reproduces the same plan for peers", () => {
  const room = world();
  const launched = lobbyAutomation(
    room,
    { code: room.code, host: true, expected: 1, min: 1 },
    0,
    () => "OTHER",
  );
  expect(launched.phase).toBe("aim");
  expect(launched.matchSeed).toBe(roomGameSeed(room));
  expect(startRoom(room, required(launched.matchSeed))).toMatchObject({
    targetIds: launched.targetIds,
    roundOriginIds: launched.roundOriginIds,
  });
});
