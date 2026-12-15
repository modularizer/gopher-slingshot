/** Keep recorded round points in the journal view without changing measured accuracy. */
import { describe, expect, it } from "vitest";
import { createRoom } from "../room";
import type { SavedMatch } from "./matchLedger";
import { calculateProgress } from "./progressSource";

const localId = "own";
const place = { latitudeDeg: 42, longitudeDeg: -115, heightMeters: 0 };
const target = { ...place, longitudeDeg: -101 };
const launch = { launcherId: "planet", azimuthDeg: 45, elevationDeg: 20, power: 1 };
const key = "TEST:17000000000:0";
const snapshot = {
  at: 1,
  game: { id: key, round: 1 },
  origin: { point: place },
  target: { id: "tokyo", point: target },
  shot: { ...launch, mode: "flight" },
  raw: { landing: target, distanceMeters: 100_000, missMeters: 0 },
  scored: { score: 5000 },
};
const measured = new Map([["shot", JSON.stringify(snapshot)]]);

function record(score: number, phase: "reveal" | "complete"): SavedMatch {
  const round = {
    playerId: localId,
    round: 1,
    originId: "seattle",
    targetId: "tokyo",
    tolerance: 0,
    launch,
    score,
  };
  return {
    key,
    at: 2,
    localId,
    state: { ...createRoom("TEST", localId, "Jerry"), matchId: key, phase },
    shots: [round, { ...round, playerId: "not-me", score: 999_999 }],
  };
}

describe("official shot points", () => {
  it.each(["reveal", "complete"] as const)(
    "uses the accepted local round score during %s, even above 5,000",
    (phase) => {
      const before = calculateProgress(measured);
      const awarded = calculateProgress(measured, [record(5008, phase)]);
      expect(awarded.shots[0]?.officialScore).toBe(5008);
      expect(awarded.rating).toBe(before.rating);
      expect(awarded.shots[0]?.replay).toEqual(before.shots[0]?.replay);
      expect(awarded.shots[0]?.missMeters).toBe(before.shots[0]?.missMeters);
    },
  );

  it("makes a newly higher official shot the best-scoring shot", () => {
    const otherShot = { ...snapshot, at: 2, game: { id: "other", round: 1 } };
    const journal = new Map([...measured, ["other", JSON.stringify(otherShot)]]);
    const before = calculateProgress(journal, [record(4999, "complete")]);
    const after = calculateProgress(journal, [record(5001, "complete")]);
    expect(before.bestScoringShot?.matchKey).toBe("other");
    expect(after.bestScoringShot?.matchKey).toBe(key);
    expect(after.rating).toBe(before.rating);
  });

  it("keeps original offline points when no matching match is available", () => {
    const other = { ...record(55_555, "complete"), key: "different-match" };
    expect(calculateProgress(measured, [other]).shots[0]?.officialScore).toBe(5000);
  });
});
