/** Check that room milestones are emitted once and carry no room or player information. */
import { describe, expect, it } from "vitest";
import { createRoom, startRoom, type RoomState } from "../room";
import { createPlayMilestones, noteRoundFired, registerPlaySignals } from "./playSignals";
import type { TelemetryKey } from "./telemetryEvents";

describe("room telemetry milestones", () => {
  it("counts the lobby, rounds, result and one played character per match", () => {
    const reports: TelemetryKey[] = [];
    const observe = createPlayMilestones((key) => reports.push(key));
    const lobby = createRoom("private-room", "private-player", "Private name");
    observe(lobby, "private-player", "classic");
    observe(lobby, "private-player", "pilot");
    const match = startRoom(lobby, 42);
    expect(match.phase).toBe("aim");
    observe(match, "private-player", "pilot");
    const refreshed = { ...match, revision: match.revision + 1 };
    observe(refreshed, "private-player", "pilot");
    const results = [{ playerId: "private-player", status: "ok" } as RoomState["results"][number]];
    observe({ ...match, phase: "reveal", results }, "private-player", "pilot");
    observe({ ...match, round: 1 }, "private-player", "classic");
    observe({ ...match, round: 1, phase: "reveal", results }, "private-player", "classic");
    observe({ ...match, round: 1, phase: "complete", results }, "private-player", "classic");
    observe({ ...match, round: 1, phase: "complete", results }, "private-player", "classic");
    expect(reports).toEqual([
      "room.joined",
      "round.1.reached",
      "costume.pilot",
      "round.completed",
      "round.1.completed",
      "round.2.reached",
      "round.completed",
      "round.2.completed",
      "match.completed",
    ]);
    observe({ ...match, matchSerial: (match.matchSerial ?? 0) + 4 }, "private-player", "classic");
    expect(reports.slice(-2)).toEqual(["round.1.reached", "costume.classic"]);
  });

  it("does not interrupt a shot when the telemetry sink throws", () => {
    const release = registerPlaySignals(() => {
      throw new Error("telemetry unavailable");
    });
    try {
      expect(() => {
        noteRoundFired(0, true);
      }).not.toThrow();
    } finally {
      release();
    }
  });

  it("does not invent completed shots or accept private costume strings or unbounded rounds", () => {
    const reports: TelemetryKey[] = [];
    const observe = createPlayMilestones((key) => reports.push(key));
    const match = startRoom(createRoom("anything", "local", "name"), 4);
    observe({ ...match, round: 100_000, phase: "reveal" }, "local", "pilot?name=private");
    expect(reports).toEqual([]);
  });
});
