/** A departing player is handled in every phase without stalling the remaining players. */
import { submitRoom } from "./roomScoring";
import { describe, expect, it } from "vitest";
import { advanceRoom, createRoom, joinRoom, startRoom } from "./room";
import type { ShotCommand } from "./room";
import { departRoomPlayer } from "./roomDeparture";
import { canContinueEarly } from "./roomTurn";

const shot: ShotCommand = { launcherId: "grass", azimuthDeg: 0, elevationDeg: 20, power: 0.5 };
function started(seconds?: 30) {
  let state = createRoom("ABCD", "h", "Host");
  state = joinRoom(state, "g1", "Guest", false);
  state = joinRoom(state, "g2", "Other", false);
  if (seconds) state = { ...state, turnSeconds: seconds };
  return startRoom(state, 1, 1000);
}

describe("waiting for launches", () => {
  it("offers early continue only 5s after the first launch in an untimed round", () => {
    const state = submitRoom(started(), "h", shot, 0, 2000);
    expect(state.phase).toBe("aim");
    expect(canContinueEarly(state, 6999)).toBe(false);
    expect(canContinueEarly(state, 7000)).toBe(true);
  });
  it("never offers early continue in a timed round", () => {
    const state = submitRoom(started(30), "h", shot, 0, 2000);
    expect(canContinueEarly(state, 60_000)).toBe(false);
  });
  it("resets the first launch time each round", () => {
    let state = started();
    state = submitRoom(state, "h", shot, 0, 2000);
    state = { ...state, phase: "reveal" };
    expect(advanceRoom(state, 3000).firstShotAt).toBeNull();
  });
  it("stops waiting for a player who left, revealing when none remain", () => {
    let state = submitRoom(started(), "h", shot, 0, 2000);
    state = submitRoom(state, "g1", shot, 0, 2000);
    const after = departRoomPlayer(state, "g2");
    expect(after.phase).toBe("reveal");
  });
});
