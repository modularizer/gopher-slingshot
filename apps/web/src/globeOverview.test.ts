/** Big rooms reduce graphics, not the number of players or the accuracy of their landings. */
import { describe, expect, it } from "vitest";
import { usesLandingOverview } from "./globeOverview";
import { playerOverlayJobs, sharedGlobePlan, sharedPathJobs } from "./sharedMatchPaths";
import { rebuildSharedPath } from "./rebuildSharedMatchPath";
import { podiumAndViewer } from "./podiumResults";
import type { ArchivedShot } from "./matchHistory";

const makeEntry = (playerId: string, round = 1): ArchivedShot => ({
  playerId,
  round,
  originId: "nyc",
  targetId: "tokyo",
  tolerance: 1,
  score: 500,
  launch: { launcherId: "grass", azimuthDeg: 200, elevationDeg: 30, power: 0.8 },
});

describe("landing overview", () => {
  it("counts shooters not shots, and only replaces other people's paths in large rooms", () => {
    const entries = Array.from({ length: 7 }, (_, i) => makeEntry("p" + String(i)));
    const twoRounds = entries.slice(0, 6).flatMap((shot) => [shot, { ...shot, round: 2 }]);
    expect(usesLandingOverview(twoRounds.map((shot) => shot.playerId))).toBe(false);
    expect(sharedGlobePlan(sharedPathJobs(twoRounds, "p0", new Map())).dots).toBe(false);
    const jobs = sharedPathJobs(entries, "p0", new Map());
    const plan = sharedGlobePlan(jobs);
    expect(plan.dots).toBe(true);
    expect(plan.overview).toHaveLength(7);
    expect(plan.overview.filter((job) => !job.landingOnly).map((job) => job.playerId)).toEqual([
      "p0",
    ]);
    expect(playerOverlayJobs(jobs, "p2").map((job) => job.playerId)).toEqual(["p2"]);
    expect(playerOverlayJobs(jobs, "p0")).toEqual([]);
  });
  it("uses the real landing from the same reconstruction, with no flight geometry on a dot", () => {
    const job = sharedPathJobs([makeEntry("guest")], "me", new Map())[0];
    if (!job) throw new Error("Missing shot");
    const full = rebuildSharedPath(job);
    const dot = rebuildSharedPath({ ...job, landingOnly: true });
    expect(full?.trajectory?.length).toBeGreaterThan(1);
    expect(full?.landing).toBeTruthy();
    expect(dot?.landing).toEqual(full?.landing);
    expect(dot?.trajectory).toBeUndefined();
  });
  it("does not plot a dot when the shot has no actual landing", () => {
    const entry = makeEntry("guest");
    if (!entry.launch) throw new Error("Missing launch");
    entry.launch.launcherId = "planet";
    entry.launch.elevationDeg = 90;
    entry.launch.power = 1;
    const job = sharedPathJobs([entry], "me", new Map())[0];
    if (!job) throw new Error("Missing shot");
    expect(rebuildSharedPath({ ...job, landingOnly: true })).toBeUndefined();
  });
});

describe("pinned results", () => {
  const players = Array.from({ length: 32 }, (_, i) => ({
    id: String(i),
    place: i + 1,
    score: 3000 - i * 30,
  }));
  it("keeps the podium in order and shows the viewer next if they finished lower", () => {
    expect(podiumAndViewer(players, "31").map(({ place }) => place)).toEqual([1, 2, 3, 32]);
    expect(podiumAndViewer(players, "1")).toEqual(players.slice(0, 3));
    expect(podiumAndViewer(players, "observer")).toEqual(players.slice(0, 3));
  });
});
