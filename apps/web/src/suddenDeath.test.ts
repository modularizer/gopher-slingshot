/** Protect the line between a real match result and a throwaway post-match prank. */
import { describe, expect, it } from "vitest";
import { archiveGame } from "./suddenDeathTestFixtures";
import {
  goalBeat,
  goalZ,
  firstBoot,
  fullTime,
  penaltyZ,
  saveBeat,
  secondBoot,
  shootoutEnd,
  shootoutMotion,
} from "./gopher/suddenDeathMotion";
import { roomPodium } from "./podiumResults";
import { shootoutCast } from "./suddenDeath";

describe("sudden death", () => {
  it("casts the actual room winner and the trailing viewer, without mutating results", () => {
    const { match, archive, runner, winner } = archiveGame();
    const before = JSON.stringify(match);
    const cast = shootoutCast(match, runner, roomPodium(match).after, archive);
    expect(cast?.runner.id).toBe(runner);
    expect(cast?.winner.id).toBe(winner);
    expect(JSON.stringify(match)).toBe(before);
  });
  it("does not offer a shootout to the winner, a spectator, or players of a tied match", () => {
    const { match, archive, runner, winner } = archiveGame();
    const tied = {
      ...match,
      players: match.players.map((player) => ({ ...player, total: 1000 })),
    };
    const standings = roomPodium(match).after;
    expect(shootoutCast(match, winner, standings, archive)).toBeUndefined();
    expect(shootoutCast(match, "visitor", standings, archive)).toBeUndefined();
    expect(shootoutCast(tied, runner, roomPodium(tied).after, archive)).toBeUndefined();
  });
  it("needs an official complete room and all score submissions", () => {
    const { match, archive, runner } = archiveGame();
    const standings = roomPodium(match).after;
    expect(shootoutCast({ ...match, phase: "reveal" }, runner, standings, archive)).toBeUndefined();
    expect(shootoutCast({ ...match, results: [] }, runner, standings, archive)).toBeUndefined();
    expect(shootoutCast(match, runner, standings, archive.slice(1))).toBeUndefined();
  });
  it("deflects the first penalty before the line and puts the second inside the net", () => {
    expect(shootoutMotion(firstBoot).ball.z).toBe(penaltyZ);
    expect(shootoutMotion(saveBeat).ball.z).toBeGreaterThan(goalZ);
    expect(shootoutMotion(saveBeat + 0.8).ball.z).toBeGreaterThan(shootoutMotion(saveBeat).ball.z);
    expect(shootoutMotion(secondBoot).ball.z).toBe(penaltyZ);
    expect(shootoutMotion(goalBeat).ball.z).toBeCloseTo(goalZ);
    expect(shootoutMotion(goalBeat + 0.63).ball.z).toBeLessThan(goalZ);
    expect(shootoutMotion(shootoutEnd).ball.x).toBeLessThan(2.31);
    expect(shootoutMotion(fullTime).cheer).toBe(1);
  });
});
