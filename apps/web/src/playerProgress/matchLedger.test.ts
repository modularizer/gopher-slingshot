/** History keeps exact known results and refuses to advertise a different course as a replay. */
import { describe, expect, it } from "vitest";
import { createRoom, startRoom } from "../room";
import { roomWithDraft } from "../roomRuleQuery";
import { exactHistoryReplay } from "./historyReplay";
import { historyMatches, savedMatchFinish, type SavedMatch } from "./matchLedger";

const root = "https://gopher.example";
const lobby = roomWithDraft(
  createRoom("PINES", "me", "Torin"),
  {
    origins: "cities",
    targets: "world",
    rounds: 3,
    difficulty: "hard",
    shotMode: "dig",
    compassAllowed: false,
  },
  { turnSeconds: 60, toleranceDegrees: 2 },
);
const start = startRoom(lobby, 0xfabc007);
const saved: SavedMatch = {
  key: "match-one",
  at: 1000,
  state: { ...start, phase: "complete" },
  localId: "me",
  shots: [],
};

describe("local match history", () => {
  it("preserves seeded course and room rules in a fresh solo URL", () => {
    const text = exactHistoryReplay(saved, "/", root);
    expect(text).toMatch(/^\/cities\/world\?/u);
    expect(text).toContain("difficulty=hard");
    expect(text).toContain("seed=0fabc007");
    expect(text).toContain("turn=60");
    expect(text).toContain("tolerance=2");
    expect(text).toContain("solo=1");
  });

  it("does not silently approximate changed courses or personal launch locations", () => {
    expect(
      exactHistoryReplay(
        {
          ...saved,
          state: { ...saved.state, targetIds: [...saved.state.targetIds].reverse() },
        },
        "/",
        root,
      ),
    ).toBeUndefined();
    expect(
      exactHistoryReplay(
        {
          ...saved,
          shots: [
            {
              round: 1,
              originId: "tokyo",
              targetId: "nyc",
              tolerance: 1,
              score: 0,
              launch: { launcherId: "planet", azimuthDeg: 0, elevationDeg: 0, power: 0.5 },
            },
          ],
        },
        "/",
        root,
      ),
    ).toBeUndefined();
  });

  it("uses the exact match once and groups older shot-only records by real match keys", () => {
    const old = (id: string, round: number, score: number) =>
      JSON.stringify({
        at: round + 100,
        game: { id, round, modeId: "world" },
        scored: { score },
        origin: { name: "Times Square" },
        target: { name: "Osaka" },
      });
    const rows = historyMatches(
      new Map([[saved.key, saved]]),
      new Map([
        ["redundant", old(saved.key, 1, 100)],
        ["ab", old("match-two", 2, 200)],
        ["aa", old("match-two", 1, 120)],
      ]),
    );
    expect(rows).toEqual([
      { saved },
      {
        journal: {
          key: "match-two",
          mode: "world",
          at: 102,
          rounds: [
            { round: 1, score: 120, at: 101, from: "Times Square", to: "Osaka" },
            { round: 2, score: 200, at: 102, from: "Times Square", to: "Osaka" },
          ],
        },
      },
    ]);
  });
});

describe("saved finish", () => {
  const player = (id: string, total: number, spectator = false) => ({
    id,
    name: id,
    total,
    spectator,
    watchOnly: spectator,
    ready: true,
    submitted: true,
  });
  const field: SavedMatch = {
    ...saved,
    participantIds: ["me", "a", "b", "c"],
    state: {
      ...saved.state,
      players: [
        player("me", 60),
        player("a", 80),
        player("b", 60),
        player("c", 20),
        player("watching", 90, true),
        player("idle", 0),
      ],
    },
  };
  it("uses competition places, including ties, and counts recorded shooters only", () => {
    expect(savedMatchFinish(field)).toEqual({ place: 2, total: 4 });
  });
  it("does not guess at unfinished games or a field with missing totals", () => {
    expect(
      savedMatchFinish({ ...field, state: { ...field.state, phase: "reveal" } }),
    ).toBeUndefined();
    expect(
      savedMatchFinish({ ...field, participantIds: ["me", "a", "b", "c", "missing"] }),
    ).toBeUndefined();
  });
});
