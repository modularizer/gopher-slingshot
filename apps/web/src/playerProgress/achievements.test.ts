/** Challenges count local, observable play and cannot mutate the accuracy formula. */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ArchivedShot } from "../matchHistory";
import {
  achievementCatalog,
  achievementFacts,
  nextAchievement,
  trackGoal,
  trackedGoal,
} from "./achievements";
import type { MeasuredShot } from "./measure";
import { readSnapshot } from "./readSnapshot";
import { hasFinishedMultiplayer, markPlayedMilestone, playedMilestone } from "./playedMilestones";
import { playerProgress } from "./summarize";

const base: MeasuredShot = {
  at: 1,
  mode: "flight",
  targetId: "tokyo",
  latitudeDeg: 35,
  longitudeDeg: 139,
  targetMeters: 100_000,
  intendedMeters: 100_000,
  firedMeters: 96_000,
  angleErrorDeg: 3,
  missMeters: 5000,
};
const noLive = { multiplayer: false, voice: false };
afterEach(() => vi.unstubAllGlobals());

describe("my Gopher play goals", () => {
  it("counts real Trivia play, deduplicates matches across rounds, and respects the unknown legacy key", () => {
    const shots: MeasuredShot[] = [
      { ...base, modeId: "trivia" },
      ...Array.from({ length: 4 }, () => ({
        ...base,
        modeId: "trivia-nature",
        matchKey: "room:match1",
      })),
      { ...base, modeId: "trivia-history", matchKey: "room:match2" },
      { ...base, modeId: "wonders", matchKey: "room:match3" },
    ];
    expect(achievementFacts(shots, noLive)).toMatchObject({ triviaPlayed: true, triviaMatches: 2 });
    expect(
      achievementFacts(
        shots.map((s) => ({ ...s, modeId: "world" })),
        noLive,
      ).triviaPlayed,
    ).toBe(false);
  });

  it("gets all eight course stamps without treating Daily as the underlying collection", () => {
    const shots = [
      "world-mix",
      "cities-mix",
      "trivia-mixed",
      "stadiums",
      "wonders",
      "mountains",
      "beaches",
    ].map((modeId) => ({ ...base, modeId }));
    const daily: MeasuredShot = { ...base, modeId: "world", daily: true };
    expect(achievementFacts([daily], noLive).stamps).toEqual(new Set(["daily"]));
    expect(achievementFacts([...shots, daily], noLive).stamps.size).toBe(8);
  });

  it("separates two shot types, five 5% hits, and ten 2% hits from the skill rating", () => {
    const shots = Array.from({ length: 5 }, () => base);
    const score = playerProgress(shots).rating;
    const accuracy = achievementCatalog.find(({ id }) => id === "precision");
    expect(accuracy?.count(achievementFacts(shots, noLive))).toBe(5);
    const both: MeasuredShot = { ...base, mode: "tunnel", missMeters: null, firedMeters: null };
    const over = { ...base, missMeters: 5000.01 };
    const inside = { ...base, missMeters: 2000 };
    expect(achievementFacts([...shots, both, over, inside], noLive)).toMatchObject({
      shotTypes: 2,
      closeHits: 6,
      sharpHits: 1,
    });
    expect(playerProgress(shots).rating).toBe(score);
  });

  it("requires two shooters in a completed online match; metadata alone is not play", () => {
    const local: ArchivedShot = {
      playerId: "me",
      round: 1,
      originId: "a",
      targetId: "b",
      tolerance: 0,
      score: 0,
      launch: { launcherId: "grass", azimuthDeg: 10, elevationDeg: 40, power: 0.6 },
    };
    const other: ArchivedShot = { ...local, playerId: "friend" };
    expect(hasFinishedMultiplayer("lobby", [local, other], "me", false)).toBe(false);
    expect(hasFinishedMultiplayer("complete", [local, other], "me", true)).toBe(false);
    expect(
      hasFinishedMultiplayer("complete", [local, { ...other, launch: undefined }], "me", false),
    ).toBe(false);
    expect(hasFinishedMultiplayer("complete", [local, other], "me", false)).toBe(true);
  });

  it("persists tracking and a local boolean, without storing voice or names", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
      removeItem: (key: string) => {
        values.delete(key);
      },
    });
    trackGoal("quiz-five");
    expect(trackedGoal()).toBe("quiz-five");
    expect(
      nextAchievement(achievementFacts([], noLive), "quiz-five", new Set(["quiz-five"]))?.id,
    ).not.toBe("quiz-five");
    markPlayedMilestone("voice");
    expect(playedMilestone("voice")).toBe(true);
    expect(values.get("gopher-played-v1:voice")).toBe("yes");
    const facts = achievementFacts([]);
    expect(nextAchievement(facts)?.id).toBe("quiz-five");
    expect(facts.voice).toBe(true);
  });

  it("reads new metadata and old match serials without guessing missing data", () => {
    const point = { latitudeDeg: 0, longitudeDeg: 0, heightMeters: 0 };
    const sample = {
      at: 2,
      origin: { point },
      target: { point, id: "test" },
      raw: { landing: null, missMeters: null, distanceMeters: 0 },
      shot: { mode: "flight", azimuthDeg: 0, elevationDeg: 0 },
    };
    expect(
      readSnapshot({
        ...sample,
        game: { date: "unknown", modeId: "world", id: "AB12:500:1", daily: true },
      }),
    ).toMatchObject({ matchKey: "AB12:500:1", daily: true });
    expect(readSnapshot({ ...sample, game: { room: "AB12", match: 2 } })?.matchKey).toBe("AB12#2");
    expect(readSnapshot({ ...sample, game: { room: "AB12", seed: 2 } })?.matchKey).toBeUndefined();
  });
});

describe("expanded enamel challenges", () => {
  const day = 86_400_000;
  const accurate = { ...base, missMeters: 1_000 };

  it("counts unique Daily Challenge play dates and the longest completed run", () => {
    const daily = [9, 11, 5, 10, 11, 8].map((at): MeasuredShot => ({
      ...base,
      at: at * day,
      daily: true,
    }));
    const facts = achievementFacts([...daily, { ...base, at: 7 * day }], noLive);
    expect(facts.extra).toMatchObject({ dailyDays: 5, dailyStreak: 4 });
  });

  it("only credits known named trivia categories, and only accurate landed shots for clues", () => {
    const trivia = (modeId: string): MeasuredShot => ({ ...accurate, modeId });
    const shots = [
      trivia("trivia-capitals"),
      trivia("trivia-capitals"),
      { ...trivia("trivia-nature"), missMeters: null, firedMeters: null },
      { ...trivia("trivia-culture"), daily: true as const },
      { ...trivia("trivia-unknown"), missMeters: 20_000 },
      trivia("trivia-mixed"),
    ];
    expect(achievementFacts(shots, noLive).extra).toMatchObject({
      triviaPacks: 2,
      triviaClose: 4,
    });
  });

  it("counts real featured destinations once and does not count misses or custom places", () => {
    const north = { ...accurate, modeId: "wonders" };
    const south = { ...accurate, modeId: "wonders", targetId: "sydney", latitudeDeg: -34 };
    const shots = [
      north,
      north,
      south,
      { ...south, daily: true as const, modeId: "mountains" },
      { ...north, targetId: "unknown-site", modeId: "stadiums" },
      { ...south, missMeters: null, firedMeters: null, modeId: "beaches" },
    ];
    expect(achievementFacts(shots, noLive).extra).toMatchObject({
      places: 2,
      hemispheres: 2,
      wonders: 2,
      mountains: 0,
      stadiums: 0,
      beaches: 0,
    });
  });

  it("requires all three raw accuracy dimensions and preserves independently earned progress", () => {
    const shots: MeasuredShot[] = [
      accurate,
      { ...accurate, mode: "tunnel" },
      { ...accurate, firedMeters: 80_000 },
      { ...accurate, angleErrorDeg: null },
      { ...accurate, missMeters: 10_000 },
      { ...accurate, missMeters: null, firedMeters: null },
    ];
    expect(achievementFacts(shots, noLive).extra).toMatchObject({
      flights: 5,
      digs: 1,
      angles: 4,
      distance: 4,
      triple: 2,
      flightsClose: 3,
      digsClose: 1,
    });
  });

  it("has unique durable IDs and a positive target for all 38 medals", () => {
    expect(achievementCatalog).toHaveLength(38);
    expect(new Set(achievementCatalog.map(({ id }) => id)).size).toBe(38);
    const noEvidence = achievementFacts([], noLive);
    for (const goal of achievementCatalog) {
      expect(goal.goal).toBeGreaterThan(0);
      expect(goal.count(noEvidence)).toBe(0);
    }
  });
});
