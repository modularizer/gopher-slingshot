/** The fake result never applies to a true bullseye, a timeout, or a spectator. */
import { describe, expect, it } from "vitest";
import { type GeoPoint, type PhysicalResult } from "@gopher/engine";
import { createRoom, type RoomState } from "./room";
import { bullseyeChance, claimBullseye, roundBullseyeGag, selectsBullseye } from "./bullseyeGag";

const id = "shooter-A";
const origin: GeoPoint = { latitudeDeg: 0, longitudeDeg: 0, heightMeters: 0 };
const destination: GeoPoint = { ...origin, longitudeDeg: 50 };
const launch = { launcherId: "planet", power: 0.9, azimuthDeg: 180, elevationDeg: 40 };
const baseline: PhysicalResult = {
  status: "landed",
  mode: "flight",
  start: origin,
  landing: { ...origin, longitudeDeg: -30 },
  trajectory: [],
  score: 55,
  impact: null,
  missMeters: 7_000_000,
  durationSeconds: 3,
  model: {
    id: "ballistic-terrain-v2",
    version: 2,
    drag: true,
    terrain: null,
    atmosphere: null,
    wind: null,
  },
};
const matchId = Array.from({ length: 120 }, (_, n) => "match-" + String(n)).find((match) =>
  selectsBullseye(JSON.stringify([match, id]), 0, 0.51),
);
if (!matchId) throw new Error("Selection fixture missing");
const state: RoomState = {
  ...createRoom("room", id, "Gopher"),
  matchId,
  phase: "reveal",
  results: [
    { playerId: id, score: 55, rawScore: 55, status: "landed", missMeters: 6_000_000, launch },
  ],
};

function evaluate(room = state, raw = baseline, target = destination) {
  return roundBullseyeGag(room, id, raw, origin, target);
}

function official(patch: Partial<RoomState["results"][number]>): RoomState {
  const [shot] = state.results;
  if (!shot) throw new Error("Score fixture missing");
  return { ...state, results: [{ ...shot, ...patch }] };
}

describe("false bullseye result gag", () => {
  it("needs both a huge raw miss and huge official miss, and uses the latter for the joke", () => {
    expect(evaluate()).toEqual({ key: JSON.stringify([matchId, id]), missMeters: 6_000_000 });
    expect(evaluate(official({ missMeters: 10 }))).toBeUndefined();
    expect(evaluate(state, { ...baseline, missMeters: 10 })).toBeUndefined();
    expect(evaluate(official({ missMeters: null }))).toBeUndefined();
    expect(evaluate(official({ missMeters: Number.NaN }))).toBeUndefined();
    expect(evaluate(official({ missMeters: 1_608_000 }))).toBeUndefined();
    expect(evaluate(official({ missMeters: 2_000_000 }))).toBeUndefined();
    expect(evaluate(state, baseline, origin)).toBeUndefined();
  });
  it("skips no-shot timers, non-landings, and spectator or historical results", () => {
    expect(evaluate(official({ status: "no-shot" }))).toBeUndefined();
    expect(evaluate(state, { ...baseline, status: "timed-out", landing: null })).toBeUndefined();
    expect(evaluate({ ...state, phase: "complete" })).toBeUndefined();
    expect(
      evaluate({
        ...state,
        players: state.players.map((player) => ({ ...player, spectator: true })),
      }),
    ).toBeUndefined();
  });
  it.each([
    [0.5, 0],
    [0.5001, 1 / 10],
    [0.6, 1 / 10],
    [0.6001, 1 / 5],
    [0.7, 1 / 5],
    [0.7001, 1 / 3],
    [0.8, 1 / 3],
    [0.8001, 1 / 2],
    [0.9, 1 / 2],
    [0.9001, 1],
    [1.2, 1],
  ])("sets the odds for a %f miss fraction to %f", (miss, chance) => {
    expect(bullseyeChance(miss)).toBe(chance);
  });

  it("allows a short shot with a sufficiently large relative miss", () => {
    const closeTarget = { ...origin, longitudeDeg: 2 };
    const shortMiss = 210_000;
    expect(
      evaluate(
        official({ missMeters: shortMiss }),
        { ...baseline, missMeters: shortMiss },
        closeTarget,
      ),
    ).toEqual({ key: JSON.stringify([matchId, id]), missMeters: shortMiss });
  });

  it.each([0.45, 0.55, 0.65, 0.75, 0.85, 0.95])(
    "uses repeatable per-round draws with the requested odds at %f",
    (miss) => {
      const key = JSON.stringify([matchId, id]);
      const draw = (n: number) => selectsBullseye(key, n, miss);
      const actual =
        Array.from({ length: 12000 }, (_, n) => draw(n)).filter(Boolean).length / 12000;
      expect(draw(719)).toBe(selectsBullseye(key, 719, miss));
      if (miss < 0.5 || miss > 0.9) expect(actual).toBe(bullseyeChance(miss));
      else expect(Math.abs(actual - bullseyeChance(miss))).toBeLessThan(0.02);
    },
  );

  it("consumes only one display per player per match", () => {
    const key = JSON.stringify([matchId, id]);
    const saved = new Map<string, string>();
    const storage = {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => {
        saved.set(key, value);
      },
    };
    expect(claimBullseye(key, storage)).toBe(true);
    expect(claimBullseye(key, storage)).toBe(false);
    expect(claimBullseye(JSON.stringify(["other-match", id]), storage)).toBe(true);
  });
});
