/** Large-room names are chosen by people, not derived from their costume or made unique. */
import { describe, expect, it } from "vitest";
import { createRoom, joinRoom, leaveLobby, renameRoomPlayer } from "./room";
import {
  isChosenRoomName,
  multiplayerNameRequired,
  requiresChosenRoomName,
  sameRoomNameCount,
} from "./roomDisplayName";

function full(count: number) {
  let state = createRoom("NAMES123", "host000", "Scout");
  for (let i = 1; i < count; i++) state = joinRoom(state, "peer" + i.toString(), "Gopher", false);
  return state;
}
describe("large room display names", () => {
  it("opens above ten active players and does not count spectators toward the threshold", () => {
    const ten = joinRoom(full(10), "observer000", "Gopher", true);
    expect(requiresChosenRoomName(ten.players)).toBe(false);
    expect(requiresChosenRoomName(full(11).players)).toBe(true);
  });
  it("does not accept a blank or default name as a chosen name", () => {
    expect(isChosenRoomName(" ")).toBe(false);
    expect(isChosenRoomName("Gopher")).toBe(false);
    expect(isChosenRoomName(" Jamie ")).toBe(true);
  });
  it("requires a name in any multiplayer room, but preserves a chosen name and allows solo defaults", () => {
    expect(multiplayerNameRequired(undefined, "")).toBe(true);
    expect(multiplayerNameRequired(false, "Gopher")).toBe(true);
    expect(multiplayerNameRequired(false, "gopher")).toBe(true);
    expect(multiplayerNameRequired(false, " Jamie ")).toBe(false);
    expect(multiplayerNameRequired(true, "")).toBe(false);
  });
  it("allows identical custom names without suffixes and counts everyone else with that name", () => {
    let state = full(11);
    state = renameRoomPlayer(state, "peer1", "Jamie");
    state = renameRoomPlayer(state, "peer2", "Jamie");
    state = renameRoomPlayer(state, "peer3", "Jamie");
    expect(state.players.filter((p) => p.name === "Jamie")).toHaveLength(3);
    expect(sameRoomNameCount(" JAMIE ", state.players, "peer3")).toBe(2);
    expect(leaveLobby(state, "peer10").players.filter((p) => p.name === "Jamie")).toHaveLength(3);
  });
});
