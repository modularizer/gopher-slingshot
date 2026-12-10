/** Personal history reuses real scoring and never expands the wire event. */
import { describe, expect, it, vi, afterEach } from "vitest";
import { createRoom, startRoom, type RoomState, type RoundScore, type ShotCommand } from "./room";
import { sendScoredShot } from "./roomScoring";
import { localShotKeyPrefix, localShotSnapshot } from "./localShotHistory";
import { resolveOrigin } from "./launchOrigins";
import { roomShotOrigin } from "./roomOrigins";
import { resolveShot } from "./shotScoring";

const id = "host11111111";
const room = startRoom(createRoom("LOCALSHOT", id, "Jerry"), 27, 1000);
const aim: ShotCommand = { launcherId: "sapling", azimuthDeg: 87, elevationDeg: 26, power: 0.4 };
afterEach(() => {
  vi.unstubAllGlobals();
});

function assertShotRecord(value: string, launch: ShotCommand, wire: RoundScore | undefined): void {
  const origin = roomShotOrigin(room, launch);
  const target = room.targetIds[room.round] ?? "";
  const committed = { ...launch, power: launch.elevationDeg < 0 ? 1 : launch.power };
  const resolved = resolveShot(origin, target, committed, room.toleranceDegrees, room.scoringRule);
  if (!resolved || !wire) throw Error("Missing accepted shot");
  const payload: unknown = JSON.parse(value);
  const snapshot = localShotSnapshot(room, { ...resolved, scored: wire }, 1000);
  expect(payload).toMatchObject(snapshot);
  expect(snapshot.origin.point).toEqual(resolved.simulation.raw.start);
  expect(snapshot.target.point).toEqual(resolveOrigin(target)?.point);
  expect(snapshot.raw.distanceMeters).toBeGreaterThan(0);
  expect(snapshot.raw.landing).toEqual(resolved.simulation.raw.landing);
  expect(snapshot.scored.landing).toEqual(resolved.simulation.adjusted.landing);
  expect(wire).toEqual({
    playerId: id,
    launch: committed,
    score: snapshot.scored.score,
    rawScore: snapshot.raw.score,
    status: snapshot.scored.status,
    missMeters: snapshot.scored.missMeters,
  });
}

describe("personal shot history", () => {
  it.each([aim, { ...aim, elevationDeg: -42 }, { ...aim, launcherId: "planet", power: 1 }])(
    "stores the resolved path for $launcherId at $elevationDeg using profile-local storage",
    (launch) => {
      const storage = new Map<string, string>();
      vi.stubGlobal("localStorage", { setItem: (k: string, v: string) => storage.set(k, v) });
      const submitLocalShot = vi.fn<(shot: RoundScore, state: RoomState) => number>(() => 1000);
      expect(sendScoredShot({ submitLocalShot }, room, id, launch)).toBe(true);
      const [entry] = Array.from(storage.entries());
      const [key, value] = entry ?? [];
      expect(key?.startsWith(localShotKeyPrefix)).toBe(true);
      if (!value) throw Error("Missing durable shot");
      assertShotRecord(value, launch, submitLocalShot.mock.calls[0]?.[0]);
      expect(sendScoredShot({ submitLocalShot }, room, id, launch)).toBe(true);
      expect(storage.size).toBe(1);
      submitLocalShot.mockReturnValue(1200);
      expect(sendScoredShot({ submitLocalShot }, room, id, launch)).toBe(true);
      expect(storage.size).toBe(2);
    },
  );

  it("ignores rejected shots and keeps accepted shots playable if storage is blocked", () => {
    const setItem = vi.fn(() => {
      throw new Error("QuotaExceededError");
    });
    vi.stubGlobal("localStorage", { setItem });
    expect(sendScoredShot({ submitLocalShot: () => undefined }, room, id, aim)).toBe(false);
    expect(setItem).not.toHaveBeenCalled();
    expect(sendScoredShot({ submitLocalShot: () => 1000 }, room, id, aim)).toBe(true);
    expect(setItem).toHaveBeenCalledOnce();
  });
});
