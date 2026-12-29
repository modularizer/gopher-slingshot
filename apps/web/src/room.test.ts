/** Pure room-state checks: late entry, reveal secrecy, host scoring and rematches. */
import { findMode } from "./locations";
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
  it("admits a late player immediately before the first shot of an untimed round", () => {
    const active = setup();
    const late = joinRoom(active, "late44444444", "Late", false);
    expect(late.players.at(-1)).toMatchObject({ spectator: false, watchOnly: false, total: 0 });
    expect(late.players.at(-1)?.costumeId).toBeDefined();
    expect(late.targetIds).toBe(active.targetIds);
    expect(late.matchId).toBe(active.matchId);
    expect(submitRoom(late, "late44444444", launch, 0).results).toHaveLength(1);
  });
  it("promotes late players next round but preserves explicit spectators", () => {
    const active = submitRoom(setup(), hostId, launch, 0);
    let room = joinRoom(active, "late44444444", "Late", false);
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

  it("follows the character without numbering its canonical name", () => {
    let state = joinRoom(createRoom("ROOM", "host", "Gopher"), "g1", "Gopher", false);
    state = claimRoomCostume(state, "g1", "ninja");
    expect(state.players[1]?.name).toBe("Kenji");
    state = renameRoomPlayer(state, "host", "Kenji");
    expect(state.players[0]?.name).toBe("Kenji");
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

describe("seeded courses", () => {
  function course(seed: number, modeId = "world") {
    let state = createRoom("ABCDEFGHI", hostId, "Host");
    state = configureRoom(state, modeId, "photo-times-square", 5, true);
    return startRoom(state, seed);
  }

  it("fixes the targets and launch spots by the seed alone", () => {
    const first = course(0xc0ffee);
    const again = course(0xc0ffee);
    expect(again.targetIds).toEqual(first.targetIds);
    expect(again.roundOriginIds).toEqual(first.roundOriginIds);
    expect(first.matchSeed).toBe(0xc0ffee);
    expect(new Set(first.targetIds).size).toBe(first.targetIds.length);
  });

  it("is not a walk down a fixed list: neighbouring seeds give unrelated courses", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 200; seed += 1) seen.add(course(seed).targetIds.join(","));
    expect(seen.size).toBeGreaterThan(190);
    const consecutive = course(7).targetIds.join();
    const world = course(8).targetIds.join();
    expect(consecutive).not.toBe(world);
  });

  it("only ever aims at places in the chosen collection", () => {
    const mountains = findMode("mountains")?.ids ?? [];
    expect(mountains.length).toBeGreaterThan(30);
    for (let seed = 0; seed < 20; seed += 1) {
      for (const id of course(seed, "mountains").targetIds) expect(mountains).toContain(id);
    }
  });

  it("keeps a collection smaller than the round count playable", () => {
    const room = course(3, "wonders");
    expect(room.targetIds).toHaveLength(5);
  });

  it("launches later rounds from the same collection the targets come from", () => {
    const mountains = findMode("mountains")?.ids ?? [];
    const origins = new Set<string>();
    for (let seed = 0; seed < 30; seed += 1) {
      const room = course(seed, "mountains");
      const later = (room.roundOriginIds ?? []).slice(1);
      for (const id of later) {
        expect(mountains).toContain(id);
        origins.add(id);
      }
      expect(room.roundOriginIds?.[0]).toBe("photo-times-square");
    }
    expect(origins.size).toBeGreaterThan(20);
  });
});
