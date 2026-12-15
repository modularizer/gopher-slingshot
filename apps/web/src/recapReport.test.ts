/** Legacy scores are recomputed; shared scores are display-only and course claims are checked. */
import { aimScoringRule } from "@gopher/engine";
import { describe, expect, it } from "vitest";
import { dailyCourse } from "./dailyCourse";
import { recapFromShots } from "./recapLink";
import { recapReport } from "./recapReport";
import { scoreShot } from "./shotScoring";
import { scoreSubmission } from "./roomScoring";
import { configureRoom, createRoom, joinRoom, startRoom } from "./room";
import type { ArchivedShot } from "./matchHistory";

const day = { date: "2026-12-05", number: 2 };

function dailyShots(): ArchivedShot[] {
  const course = dailyCourse(day.date, day.number);
  if (!course) throw new Error("no course");
  return course.targetIds.map((targetId, index) => ({
    playerId: "me",
    round: index + 1,
    targetId,
    originId: course.originIds[index] ?? "",
    tolerance: 1,
    score: 0,
    launch: { launcherId: "toothpick", azimuthDeg: 40 + index * 30, elevationDeg: 25, power: 0.6 },
  }));
}

describe("recap report", () => {
  it("scores every round with the shared engine, adding up to the total", () => {
    const recap = recapFromShots({ name: "Jerry", tolerance: 1, rounds: 5, shots: dailyShots() });
    if (!recap) throw new Error("no recap");
    const report = recapReport(recap);
    expect(report.rows).toHaveLength(5);
    const expected = recap.shots.map((s) =>
      s.launch ? scoreShot(s.originId, s.targetId, s.launch, 1)?.score : 0,
    );
    expect(report.rows.map(({ outcome }) => outcome?.score)).toEqual(expected);
    expect(report.total).toBe(expected.reduce<number>((sum, score) => sum + (score ?? 0), 0));
    expect(report.rawTotal).toBeGreaterThanOrEqual(0);
    expect(report.placesChanged).toBe(false);
  });

  it("shows the official snapshot without treating it as reconstructed or score-verified", () => {
    const recap = recapFromShots({
      name: "Jerry",
      tolerance: 1,
      rounds: 5,
      shots: dailyShots().map((shot, i) => ({ ...shot, score: i === 0 ? 150_001 : 0 })),
      officialTotal: 149_999,
      daily: day,
    });
    if (!recap) throw new Error("no recap");
    const report = recapReport(recap);
    expect(report.rows.map((row) => row.score)).toEqual([150_001, 0, 0, 0, 0]);
    expect(report.rows[0]?.outcome?.score).not.toBe(150_001);
    expect(report.total).toBe(149_999);
    expect(report.scoreSource).toBe("shared");
    expect(report.daily).toBe("verified"); // Course verification alone.
    expect(recapReport({ ...recap, daily: { ...day, number: 3 } }).daily).toBe("mismatch");
  });

  it("matches what a live room scored for the same shot, even for a downward tunnel shot", () => {
    let room = createRoom("RECAPROOM", "host11111111", "Host");
    room = configureRoom(room, "world", "photo-times-square", 3, true);
    room = startRoom(joinRoom(room, "guest2222222", "Guest", false), 11, 1000, aimScoringRule);
    const launch = { launcherId: "planet", azimuthDeg: 123, elevationDeg: -40, power: 0.3 };
    const live = scoreSubmission(room, "host11111111", launch);
    expect(live).not.toBeNull();
    const origin = room.roundOriginIds?.[0] ?? room.originId;
    const normalized = { ...launch, power: 1 };
    const again = scoreShot(
      origin,
      room.targetIds[0] ?? "",
      normalized,
      room.toleranceDegrees,
      room.scoringRule,
    );
    expect(again?.score).toBe(live?.score);
    expect(again?.rawScore).toBe(live?.rawScore);
    expect(again?.missMeters).toBe(live?.missMeters);
  });

  it("verifies a true daily claim and flags a false one", () => {
    const shots = dailyShots();
    const real = recapFromShots({ name: "A", tolerance: 1, rounds: 5, shots, daily: day });
    expect(real && recapReport(real).daily).toBe("verified");
    const other = recapFromShots({
      name: "A",
      tolerance: 1,
      rounds: 5,
      shots,
      daily: { ...day, number: 3 },
    });
    expect(other && recapReport(other).daily).toBe("mismatch");
    const plain = recapFromShots({ name: "A", tolerance: 1, rounds: 5, shots });
    expect(plain && recapReport(plain).daily).toBe("none");
  });

  it("notices when the places have changed since the link was made", () => {
    const recap = recapFromShots({ name: "A", tolerance: 1, rounds: 5, shots: dailyShots() });
    if (!recap) throw new Error("no recap");
    expect(recapReport({ ...recap, checksum: "00000000" }).placesChanged).toBe(true);
  });

  it("scores a passed turn as zero", () => {
    const shots = dailyShots().map((s) => (s.round === 1 ? { ...s, launch: undefined } : s));
    const recap = recapFromShots({ name: "A", tolerance: 1, rounds: 5, shots });
    const report = recap && recapReport(recap);
    expect(report?.rows[0]?.outcome).toBeUndefined();
  });
});
