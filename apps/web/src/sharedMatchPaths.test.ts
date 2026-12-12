/** Shared history does not drop another player, recolor a route or retain an oversized path. */
import type { TrajectorySample } from "@gopher/engine";
import { expect, it, vi } from "vitest";
import type { MatchGlobeShot } from "./matchGlobeScene";
import type { ArchivedShot } from "./matchHistory";
import { sharedGlobeTracks } from "./sharedGlobeTracks";
import { maxMatchEntries, sharedPathJobs, simplifySharedPath } from "./sharedMatchPaths";

function archived(round: number, playerId?: string): ArchivedShot {
  return {
    round,
    playerId,
    originId: "sfo",
    targetId: "tokyo",
    tolerance: 1,
    score: 500,
    launch: { launcherId: "planet", azimuthDeg: 200, elevationDeg: -30, power: 1 },
  };
}

it("keeps both players for each round and highlights old anonymous shots only for their owner", () => {
  const rows = [archived(1, "guest"), archived(1), archived(2, "guest"), archived(1, "guest")];
  const colors = new Map([
    ["me", "#75e6ff"],
    ["guest", "#ffc75c"],
  ]);
  expect(
    sharedPathJobs(rows, "me", colors).map(({ playerId, color, local }) => [
      playerId,
      color,
      local,
    ]),
  ).toEqual([
    ["me", "#75e6ff", true],
    ["guest", "#ffc75c", false],
    ["guest", "#ffc75c", false],
  ]);
  expect(sharedPathJobs(rows, undefined, colors).some(({ local }) => local)).toBe(false);
});

it("has space for every player in all ten rounds of a full match", () => {
  const archive = Array.from({ length: 32 }, (_, i) =>
    Array.from({ length: 10 }, (_, round) => archived(round + 1, "player" + i.toString())),
  ).flat();
  expect(sharedPathJobs(archive, "player0", new Map())).toHaveLength(maxMatchEntries);
});

it("limits expensive dense tracks without dropping endpoints or altitude extremes", () => {
  const samples: TrajectorySample[] = Array.from({ length: 1000 }, (_, i) => ({
    timeSeconds: i,
    velocityEcefMps: [0, 0, 0],
    position: {
      latitudeDeg: 50,
      longitudeDeg: 20,
      heightMeters: i === 571 ? 95000 : i === 721 ? -50000 : 0,
    },
  }));
  const path = simplifySharedPath(samples);
  expect(path.length).toBeLessThanOrEqual(96);
  expect(path[0]).toBe(samples[0]);
  expect(path.at(-1)).toBe(samples.at(-1));
  expect(path).toContain(samples[571]);
  expect(path).toContain(samples[721]);
});

it("incrementally plots everyone, supports pending filters, and restores all without reloading", () => {
  const point = { latitudeDeg: 37.2, longitudeDeg: -122.4, heightMeters: 0 };
  const origin = { ...point, latitudeDeg: 44 };
  const host: MatchGlobeShot = {
    playerId: "host",
    round: 1,
    origin,
    originName: "Launch",
    target: point,
    targetName: "Target",
    score: 90,
  };
  const guest = { ...host, playerId: "guest", local: true };
  const art: {
    playerId: string | undefined;
    local?: boolean | undefined;
    group: { visible: boolean };
  }[] = [];
  const planet = vi.fn();
  const focus = vi.fn();
  const tracks = sharedGlobeTracks(
    [],
    art,
    (shot) => ({ playerId: shot.playerId, local: shot.local, group: { visible: true } }),
    planet,
    focus,
    () => {},
  );
  tracks.filterPlayer("guest");
  tracks.append([host]);
  expect(art.map(({ group }) => group.visible)).toEqual([false]);
  tracks.append([guest]);
  expect(art.map(({ group }) => group.visible)).toEqual([false, true]);
  expect(focus).toHaveBeenCalledWith(guest);
  tracks.filterPlayer("host");
  expect(art.map(({ group }) => group.visible)).toEqual([true, true]);
  tracks.filterPlayer(undefined);
  expect(art.map(({ group }) => group.visible)).toEqual([true, true]);
  expect(planet).toHaveBeenCalledTimes(1);
});
