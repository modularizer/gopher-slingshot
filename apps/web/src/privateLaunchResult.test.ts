/** Verify the accepted room payload and the private replay use different data. */
import {
  bearingDegrees,
  longRouteScoringRule,
  normalizeHeadingDegrees,
  scoreLanding,
  surfaceDistanceMeters,
  type GeoPoint,
  type TolerantResult,
} from "@gopher/engine";
import { afterEach, expect, it, vi } from "vitest";
import { exactLocalLaunch } from "./privateLaunchResult";
import { setLaunchPrivacy } from "./publicLaunchPrivacy";
import { createRoom, startRoom, type RoundScore, type ShotCommand } from "./room";
import { sendScoredShot } from "./roomScoring";
import { resolveShot } from "./shotScoring";
import { resolveOrigin } from "./launchOrigins";
import { buildRoundGlobeShot, roundGlobeInputs } from "./roundGlobe";
import { validResult } from "./peerValidation";

const player = "host11111111";
const gps = "geo:gps:44.12345:-121.34567:1099.0";
const shot: ShotCommand = {
  originId: gps,
  launcherId: "sapling",
  azimuthDeg: 217.219,
  elevationDeg: 24.725,
  power: 0.611,
};

function required<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw Error("Missing test data");
  return value;
}

afterEach(() => {
  setLaunchPrivacy("nearby");
  vi.unstubAllGlobals();
});

it.each(["nearby", "different-city"] as const)(
  "transmits the expected public landing but never the raw launch (%s)",
  (mode) => {
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    setLaunchPrivacy(mode);
    const room = startRoom(createRoom("PM-ABCD", player, "Scout"), 273, 1000, longRouteScoringRule);
    const targetId = room.targetIds[room.round] ?? "";
    const target = required(resolveOrigin(targetId));
    const expected = required(
      resolveShot(gps, targetId, shot, room.toleranceDegrees, room.scoringRule),
    );
    const capture = vi.fn<(_score: RoundScore) => number>(() => 1100);
    expect(sendScoredShot({ submitLocalShot: capture }, room, player, shot)).toBe(true);
    const record = required(capture.mock.calls[0]?.[0]);
    const landing = required(expected.simulation.adjusted.landing);
    const sharedShot = required(record.publicShot);
    const serialized = JSON.stringify(record);
    expect(validResult(record)).toBe(true);
    expect(serialized).not.toContain(gps);
    for (const secret of [shot.azimuthDeg, shot.elevationDeg, shot.power])
      expect(serialized).not.toContain(`:${secret.toString()},`);
    expect(sharedShot.landing).not.toEqual(landing);
    assertSharedMiss(record, expected.simulation, target.point);
    if (mode === "different-city") expect(record.launch.originId).toBe("sf");
    const received = { ...room, results: [record] };
    expect(exactLocalLaunch(received, player)).toEqual(shot);
    const inputForPeer = required(
      roundGlobeInputs(received, target).find((row) => row.playerId === player),
    );
    const share = buildRoundGlobeShot(inputForPeer);
    expect(share.approximate).toBe(true);
    expect(share.landing).toEqual(sharedShot.landing);
    expect(share.trajectory?.at(-1)?.position).toEqual(sharedShot.landing);
    if (mode === "nearby")
      expect(surfaceDistanceMeters(share.origin, expected.origin.point)).toBeLessThan(32187);
    const own = roundGlobeInputs(received, target, player).find((row) => row.playerId === player);
    expect(own?.launch).toEqual(shot);
  },
);

function assertSharedMiss(record: RoundScore, simulation: TolerantResult, target: GeoPoint) {
  const physical = simulation.adjusted;
  const rawLanding = required(physical.landing);
  const shared = required(record.publicShot);
  const landing = required(shared.landing);
  const miss = required(shared.miss);
  const standIn = required(resolveOrigin(required(record.launch.originId)));
  const publicMissMeters = surfaceDistanceMeters(target, landing);
  const publicPercent = (100 * publicMissMeters) / surfaceDistanceMeters(standIn.point, target);
  const exactPercent =
    (100 * surfaceDistanceMeters(target, rawLanding)) /
    surfaceDistanceMeters(physical.start, target);
  expect(miss.percent).toBeCloseTo(exactPercent, 6);
  expect(publicPercent).toBeCloseTo(exactPercent, 6);
  expect(record.missMeters).toBe(publicMissMeters);
  const trueBearing = bearingDegrees(target, rawLanding);
  const translated = bearingDegrees(target, landing);
  const difference = normalizeHeadingDegrees(translated - trueBearing + 180) - 180;
  expect(Math.abs(difference)).toBeLessThanOrEqual(0.051);
  expect(record.score).toBe(physical.score);
  expect(scoreLanding(publicPercent) + (record.longRouteBonus ?? 0)).toBe(record.score);
}
