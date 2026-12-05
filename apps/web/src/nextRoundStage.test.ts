/** Warm only an authoritative upcoming shot and avoid extra canvases on constrained devices. */
import { describe, expect, it } from "vitest";
import { canStageNextRound, nextRoundStage } from "./nextRoundStage";
import { createRoom, startRoom } from "./room";

describe("next round launcher", () => {
  it("uses the committed next round locations and does not advance the room", () => {
    const lobby = { ...createRoom("AIM", "host", "Ada"), rounds: 2 };
    expect(nextRoundStage(lobby)).toBeUndefined();
    const room = startRoom(lobby, 3, 0);
    const next = nextRoundStage(room);
    expect(next?.round).toBe(1);
    expect(next?.origin.id).toBe(room.roundOriginIds?.[1]);
    expect(next?.target.id).toBe(room.targetIds[1]);
    expect(room.round).toBe(0);
    expect(nextRoundStage({ ...room, round: 1 })).toBeUndefined();
  });

  it("never opens a second canvas on compact, slow, or low-memory hardware", () => {
    expect(canStageNextRound(true, 8, 8, true)).toBe(false);
    expect(canStageNextRound(false, 2, 8, true)).toBe(false);
    expect(canStageNextRound(false, 8, 2, true)).toBe(false);
    expect(canStageNextRound(false, 8, 8, false)).toBe(false);
    expect(canStageNextRound(false, 8, 8, true)).toBe(true);
  });
});
