/** Verify fair, device-local comparisons across completed games. */
import { describe, expect, it } from "vitest";
import { aimScoringRule } from "@gopher/engine";
import { createRoom, type RoomState } from "../room";
import type { ArchivedShot } from "../matchHistory";
import { comparableMatchTotal, compareMatch } from "./matchComparison";
import type { SavedMatch } from "./matchLedger";

const id = "local-player";
const state: RoomState & { phase: "complete" } = {
  ...createRoom("TEST", id, "Scout"),
  phase: "complete",
  matchId: "current",
  rounds: 2,
  round: 1,
};

const launch = { launcherId: "classic", azimuthDeg: 0, elevationDeg: 30, power: 1 };
function shot(round: number, score: number, extra: Partial<ArchivedShot> = {}): ArchivedShot {
  return {
    round,
    score,
    originId: "photo-times-square",
    targetId: "alhambra",
    tolerance: 1,
    launch,
    ...extra,
  };
}

function match(
  key: string,
  at: number,
  score: number,
  rules: Partial<SavedMatch["state"]> = {},
): SavedMatch {
  const localId = "browser-id-for-" + key;
  return {
    key,
    at,
    localId,
    state: {
      ...state,
      matchId: key,
      players: state.players.map((p) => ({ ...p, id: localId, total: score })),
      ...rules,
    },
    shots: [
      shot(1, score, { playerId: localId }),
      shot(2, 0, { playerId: localId, launch: undefined }),
    ],
  };
}

describe("personal game progression", () => {
  it("uses the leaderboard total, including the cookie points and real Robin Hood transfer, once", () => {
    expect(
      comparableMatchTotal(
        { ...state, players: state.players.map((p) => ({ ...p, total: 211 })) },
        id,
        [
          shot(1, 213, { appealBonus: 13 }),
          shot(2, 0, { launch: undefined }),
          shot(1, 999, { playerId: "elsewhere" }),
        ],
      ),
    ).toBe(211);
  });

  it("immediately uses official totals above the shot cap and excludes a spectator", () => {
    const players = state.players.map((p) => ({ ...p, total: 100_001 }));
    const rounds = [shot(1, 4000), shot(2, 4100)];
    expect(comparableMatchTotal({ ...state, players }, id, rounds)).toBe(100_001);
    expect(
      comparableMatchTotal(
        { ...state, players: players.map((p) => ({ ...p, spectator: true })) },
        id,
        rounds,
      ),
    ).toBeUndefined();
  });

  it("does not compare partial games, spectators or sessions with no played shots", () => {
    expect(
      comparableMatchTotal({ ...state, phase: "reveal" }, id, [shot(1, 10), shot(2, 20)]),
    ).toBeUndefined();
    expect(comparableMatchTotal(state, id, [shot(1, 10)])).toBeUndefined();
    expect(
      comparableMatchTotal(state, id, [shot(1, 999, { playerId: "elsewhere" }), shot(2, 10)]),
    ).toBeUndefined();
    expect(
      comparableMatchTotal(state, id, [
        shot(1, 0, { launch: undefined }),
        shot(2, 0, { launch: undefined }),
      ]),
    ).toBeUndefined();
  });

  it("only compares compatible completed games, including old local identities, excluding the current match", () => {
    const result = compareMatch(state, 150, [
      match("one", 1, 50),
      match("two", 2, 101),
      match("current", 3, 999),
      match("different-rounds", 4, 999, { rounds: 1 }),
      match("different-difficulty", 5, 999, { difficulty: "hard" }),
      match("different-mode", 6, 999, { modeId: "another" }),
      match("different-origins", 7, 999, { allowPlayerOrigins: false }),
      match("different-score-rule", 8, 999, { scoringRule: aimScoringRule }),
      match("different-aids", 9, 999, { compassAllowed: false }),
      match("different-shot-kind", 10, 999, { shotMode: "dig" }),
      match("different-timer", 11, 999, { turnSeconds: 30 }),
      match("different-blindness", 12, 999, { blind: false }),
      match("unfinished", 13, 999, { phase: "reveal" }),
    ]);
    expect(result).toMatchObject({ current: 150, count: 2, usual: 75.5, best: 101 });
    expect(result.history.map(({ key }) => key)).toEqual(["one", "two"]);
  });

  it("has no baseline for the first game and does not compare an archived game to later games", () => {
    expect(compareMatch(state, 100, [])).toEqual({
      current: 100,
      count: 0,
      usual: undefined,
      best: undefined,
      history: [],
    });
    expect(
      compareMatch(
        state,
        100,
        [match("after", 4, 500), match("current", 3, 100), match("before", 2, 50)],
        true,
      ),
    ).toMatchObject({ current: 100, count: 1, usual: 50, best: 50 });
  });

  it("includes every matching game in chronological order, not only the latest seven", () => {
    const result = compareMatch(
      state,
      100,
      Array.from({ length: 12 }, (_, i) => match("game-" + String(i), i, 100 - i)).reverse(),
    );
    expect(result).toMatchObject({ count: 12, best: 100, usual: 94.5 });
    expect(result.history.map(({ score }) => score)).toEqual([
      100, 99, 98, 97, 96, 95, 94, 93, 92, 91, 90, 89,
    ]);
  });
});
