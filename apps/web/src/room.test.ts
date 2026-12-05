/** Pure room-state checks: late entry, reveal secrecy, host scoring and rematches. */
import { submitRoom } from "./roomScoring";
import { describe, expect, it } from "vitest";
import {
  advanceRoom,
  claimRoomCostume,
  renameRoomPlayer,
  configureRoom,
  createRoom,
  joinRoom,
  previewRoomCostume,
  publicRoom,
  readyRoom,
  resetRoom,
  revealRoom,
  startRoom,
} from "./room";

const hostId = "host11111111";
const guestId = "guest22222222";
const launch = { launcherId: "planet", azimuthDeg: 90, elevationDeg: -50, power: 0.8 };
function setup() {
  let state = createRoom("ABCDEFGHI", hostId, "Host");
  state = joinRoom(state, guestId, "Guest", false);
  state = configureRoom(state, "world", "nyc", 3, true);
  return startRoom(state, 0);
}
describe("room reducer", () => {
  it("creates a lobby and snapshots a repeatable target sequence", () => {
    const room = setup();
    expect(room.phase).toBe("aim");
    expect(room.targetIds).toHaveLength(3);
    expect(room.targetIds).toEqual(setup().targetIds);
    expect(room.players).toHaveLength(2);
  });
  it("does not leak current shots or point totals during blind play", () => {
    const room = submitRoom(setup(), guestId, launch, 0);
    expect(room.players.find((p) => p.id === guestId)?.submitted).toBe(true);
    expect(room.results).toHaveLength(1);
    expect(publicRoom(room).results).toHaveLength(0);
    expect(publicRoom(room).players.find((p) => p.id === guestId)?.total).toBe(0);
    const revealed = revealRoom(room);
    expect(publicRoom(revealed).results).toHaveLength(1);
  });
  it("rejects spectator shots and duplicate submissions", () => {
    let room = joinRoom(setup(), "watch3333333", "Watcher", true);
    room = submitRoom(room, "watch3333333", launch, 0);
    expect(room.results).toHaveLength(0);
    room = submitRoom(room, guestId, launch, 0);
    expect(submitRoom(room, guestId, launch, 0)).toBe(room);
  });
  it("reveals when all eligible players submit and moves to the next round", () => {
    let room = submitRoom(setup(), hostId, launch, 0);
    expect(room.phase).toBe("aim");
    room = submitRoom(room, guestId, launch, 0);
    expect(room.phase).toBe("reveal");
    room = advanceRoom(room);
    expect(room.phase).toBe("aim");
    expect(room.round).toBe(1);
    expect(room.results).toHaveLength(0);
  });
  it("promotes late players next round but preserves explicit spectators", () => {
    let room = joinRoom(setup(), "late44444444", "Late", false);
    room = joinRoom(room, "watch3333333", "Watcher", true);
    expect(room.players.find((p) => p.id === "late44444444")?.spectator).toBe(true);
    room = advanceRoom(revealRoom(room));
    expect(room.players.find((p) => p.id === "late44444444")?.spectator).toBe(false);
    expect(room.players.find((p) => p.id === "watch3333333")?.spectator).toBe(true);
  });
  it("preserves players through a rematch and allows ready toggles in lobby", () => {
    let room = setup();
    for (let i = 0; i < 3; i++) {
      room = advanceRoom(revealRoom(room));
    }
    expect(room.phase).toBe("complete");
    room = resetRoom(room);
    expect(room.phase).toBe("lobby");
    expect(room.players).toHaveLength(2);
    room = readyRoom(room, guestId, true);
    expect(room.players.find((p) => p.id === guestId)?.ready).toBe(true);
  });
  it("enforces range and round identity on shots", () => {
    const state = setup();
    expect(submitRoom(state, guestId, launch, 1)).toBe(state);
    expect(submitRoom(state, guestId, { ...launch, power: 2 }, 0)).toBe(state);
    expect(submitRoom(state, "stranger", launch, 0)).toBe(state);
  });
});

describe("player names", () => {
  it("defaults to the character's name and never repeats a name", () => {
    let state = createRoom("ROOM", "host", "Gopher");
    state = joinRoom(state, "g1", "Gopher", false);
    state = joinRoom(state, "g2", "Sam", false);
    state = joinRoom(state, "g3", "sam", false);
    const names = state.players.map((p) => p.name);
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length);
    expect(names).not.toContain("Gopher");
    expect(names[2]).toBe("Sam");
    expect(names[3]).toBe("sam 2");
  });

  it("follows the character and lets the existing holder keep a name", () => {
    let state = joinRoom(createRoom("ROOM", "host", "Gopher"), "g1", "Gopher", false);
    state = claimRoomCostume(state, "g1", "ninja");
    expect(state.players[1]?.name).toBe("Kenji");
    state = renameRoomPlayer(state, "host", "Kenji");
    expect(state.players[0]?.name).toBe("Kenji 2");
    expect(state.players[1]?.name).toBe("Kenji");
  });
});

describe("default player names", () => {
  it("follow the previewed character instead of the first assigned one", () => {
    let state = createRoom("ABCDEFGHI", hostId, "Gopher");
    state = previewRoomCostume(state, hostId, ["classic"]);
    const first = state.players[0]?.name;
    state = previewRoomCostume(state, hostId, ["explorer"]);
    expect(state.players[0]?.name).not.toBe(first);
    expect(state.players[0]?.autoName).toBe(true);
  });
});

describe("per-round launch origins", () => {
  it("starts every later round from a different spot than the one before", () => {
    const started = startRoom(createRoom("TEST", "0123456789ab", "Milo"), 7, 1800000000000);
    const ids = started.roundOriginIds ?? [];
    expect(ids).toHaveLength(started.rounds);
    expect(ids[0]).toBe(started.originId);
    ids.slice(1).forEach((id, index) => {
      expect(id).not.toBe(ids[index]);
    });
    expect(new Set(ids).size).toBeGreaterThan(2);
  });
});

describe("per-round launch origins", () => {
  it("starts every later round from a different spot than the one before", () => {
    const started = startRoom(createRoom("TEST", "0123456789ab", "Milo"), 7, 1800000000000);
    const ids = started.roundOriginIds ?? [];
    expect(ids).toHaveLength(started.rounds);
    expect(ids[0]).toBe(started.originId);
    ids.slice(1).forEach((id, index) => {
      expect(id).not.toBe(ids[index]);
    });
    expect(new Set(ids).size).toBeGreaterThan(2);
  });
});
