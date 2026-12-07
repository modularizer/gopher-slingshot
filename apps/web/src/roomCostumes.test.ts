/** Room authority must agree with the visual picker on ownership and overflow. */
import { describe, expect, it } from "vitest";
import { decodePeerMessage } from "./peerValidation";
import {
  characterSeats,
  hasOpenCharacterSeat,
  effectiveCostume,
  lobbyWardrobeAllocation,
  roomClaims,
} from "./roomCostumes";
import {
  advanceRoom,
  claimRoomCostume,
  createRoom,
  joinRoom,
  leaveLobby,
  previewRoomCostume,
  resetRoom,
  startRoom,
} from "./room";

import { setRoomObserver } from "./roomObserver";

const host = "host0000";
const guest = "guest000";
const room = () => joinRoom(createRoom("ABCDEFGH2", host, "Bramble"), guest, "Moss", false);

describe("room costume claims", () => {
  it("serializes competing claims and frees the old costume on a change", () => {
    const claimed = claimRoomCostume(room(), host, "pilot");
    expect(claimRoomCostume(claimed, guest, "pilot")).toBe(claimed);
    expect(roomClaims(claimed.players).get("pilot")).toBe("Bramble");
    const changed = claimRoomCostume(claimed, host, "wizard");
    const reclaimed = claimRoomCostume(changed, guest, "pilot");
    expect(roomClaims(reclaimed.players).get("pilot")).toBe("Moss");
    expect(roomClaims(reclaimed.players).get("wizard")).toBe("Bramble");
  });

  it("only allows active room members to claim valid costumes before play", () => {
    const state = joinRoom(room(), "watcher0", "Fern", true);
    expect(claimRoomCostume(state, "watcher0", "classic")).toBe(state);
    expect(claimRoomCostume(state, "unknown0", "classic")).toBe(state);
    expect(claimRoomCostume(state, host, "not-a-costume")).toBe(state);
    const started = startRoom(state, 4);
    const active = started.players.filter((player) => !player.spectator);
    expect(new Set(active.map((p) => p.costumeId)).size).toBe(active.length);
    expect(active.every((player) => player.costumeId)).toBe(true);
    expect(claimRoomCostume(started, host, "viking")).toBe(started);
  });

  function fullLobby() {
    let state = claimRoomCostume(room(), host, "classic");
    for (let i = 0; i < characterSeats - 2; i++) {
      state = joinRoom(state, "member" + String(i), "Gopher " + String(i), false);
    }
    return state;
  }

  it("never shares a costume; overflow can watch and play only when a seat opens", () => {
    const full = fullLobby();
    expect(hasOpenCharacterSeat(full.players)).toBe(false);
    expect(claimRoomCostume(full, guest, "classic")).toBe(full);
    const overflow = joinRoom(full, "overflow", "Gopher", false);
    expect(overflow.players.at(-1)).toMatchObject({ spectator: true, watchOnly: true });
    expect(setRoomObserver(overflow, "overflow", false)).toBe(overflow);
    const available = leaveLobby(overflow, "member0");
    const promoted = setRoomObserver(available, "overflow", false);
    expect(promoted.players.at(-1)?.spectator).toBe(false);
    const active = startRoom(promoted, 4).players.filter((player) => !player.spectator);
    expect(new Set(active.map(({ costumeId }) => costumeId)).size).toBe(characterSeats);
  });

  it("keeps existing players ahead of late players when all round seats are in use", () => {
    const active = startRoom(fullLobby(), 4);
    const late = joinRoom(active, "late-entry", "Gopher", false);
    const next = advanceRoom({ ...late, phase: "reveal" }, 1000);
    expect(next.players.at(-1)).toMatchObject({ spectator: true, watchOnly: false });
    const opened = setRoomObserver(next, guest, true);
    const promoted = advanceRoom({ ...opened, phase: "reveal" }, 2000);
    expect(promoted.players.at(-1)?.spectator).toBe(false);
    const outfits = promoted.players.filter((p) => !p.spectator).map((p) => p.costumeId);
    expect(new Set(outfits).size).toBe(outfits.length);
  });

  it("frees a claim when its player leaves before the round", () => {
    const claimed = claimRoomCostume(room(), guest, "pilot");
    const left = leaveLobby(claimed, guest);
    expect(roomClaims(left.players).has("pilot")).toBe(false);
    expect(claimRoomCostume(left, host, "pilot")).not.toBe(left);
    expect(leaveLobby(left, host)).toBe(left);
  });

  it("round-trips the claim, leave and 21-plus-player room messages", () => {
    const message = { kind: "costume", id: host, costumeId: "pilot" };
    expect(decodePeerMessage("GS1:" + JSON.stringify(message))).toEqual(message);
    expect(
      decodePeerMessage("GS1:" + JSON.stringify({ ...message, costumeId: "unknown" })),
    ).toBeNull();
    const leave = { kind: "leave", id: guest };
    expect(decodePeerMessage("GS1:" + JSON.stringify(leave))).toEqual(leave);
    let state = claimRoomCostume(room(), host, "classic");
    for (let i = 0; i < 20; i++) {
      state = joinRoom(state, "member0" + String(i), "Player " + String(i), false);
    }
    const update = { kind: "state", value: startRoom(state, 0) };
    expect(decodePeerMessage("GS1:" + JSON.stringify(update))).toEqual(update);
  });
});

describe("wardrobe allocation for a joining player", () => {
  it.each([false, true])(
    "puts the guest on Pilot and labels the host's Classic (locked=%s)",
    (locked) => {
      const state = locked ? claimRoomCostume(room(), host, "classic") : room();
      const wardrobe = lobbyWardrobeAllocation(state.players, guest);
      expect(wardrobe.assigned).toBe("pilot");
      expect(wardrobe.owners.get("classic")).toBe("Bramble");
      expect(wardrobe.owners.get("pilot")).toBe("Moss");
      expect(wardrobe.occupied.has("classic")).toBe(true);
      expect(wardrobe.occupied.has("pilot")).toBe(false);
    },
  );

  it("uses different owner labels when two peers preview the same costume", () => {
    let state = previewRoomCostume(room(), host, ["medic", "pilot"]);
    state = previewRoomCostume(state, guest, ["medic", "wizard"]);
    const wardrobe = lobbyWardrobeAllocation(state.players, guest);
    expect(wardrobe.assigned).toBe("wizard");
    expect(wardrobe.owners.get("medic")).toBe("Bramble");
    expect(wardrobe.owners.get("wizard")).toBe("Moss");
  });
});

describe("automatic spotlight use", () => {
  it("uses the recent available spotlight without claiming it", () => {
    const incoming = previewRoomCostume(room(), guest, ["wizard", "pilot", "classic"]);
    const changed = previewRoomCostume(incoming, guest, ["robot", "pilot", "classic"]);
    const chosen = changed.players.find(({ id }) => id === guest);
    if (!chosen) throw new Error("Expected the guest");
    expect(chosen.costumeId).toBeUndefined();
    expect(effectiveCostume(chosen, changed.players)).toBe("robot");
    expect(roomClaims(changed.players).size).toBe(0);
    const unavailable = claimRoomCostume(changed, host, "robot");
    expect(effectiveCostume(chosen, unavailable.players)).toBe("wizard");
    expect(previewRoomCostume(unavailable, guest, ["robot"])).toBe(unavailable);
  });

  it("keeps explicit locks through a round while automatic assignments remain provisional", () => {
    let state = claimRoomCostume(room(), guest, "classic");
    state = previewRoomCostume(state, host, ["pilot", "wizard"]);
    const match = startRoom(state, 5);
    const a = match.players.find(({ id }) => id === host);
    const b = match.players.find(({ id }) => id === guest);
    expect(a).toMatchObject({ costumeId: "pilot", tentativeCostume: true });
    expect(b).toMatchObject({ costumeId: "classic" });
    const lobby = resetRoom({ ...match, phase: "complete" });
    expect(roomClaims(lobby.players).get("classic")).toBe("Moss");
    expect(roomClaims(lobby.players).has("pilot")).toBe(false);
  });

  it("respects active locks over identical provisional picks at start", () => {
    let state = previewRoomCostume(room(), host, ["pilot", "wizard"]);
    state = previewRoomCostume(state, guest, ["pilot", "classic"]);
    const players = startRoom(state, 5).players;
    expect(players.map((player) => player.costumeId)).toEqual(["pilot", "classic"]);
    const locked = startRoom(claimRoomCostume(state, guest, "pilot"), 5).players;
    expect(locked.map((player) => player.costumeId)).toEqual(["wizard", "pilot"]);
  });

  it("validates provisional requests from room peers", () => {
    const preview = {
      kind: "preview",
      id: guest,
      preferences: ["wizard", "classic"],
    };
    expect(decodePeerMessage("GS1:" + JSON.stringify(preview))).toEqual(preview);
    expect(
      decodePeerMessage("GS1:" + JSON.stringify({ ...preview, preferences: ["unknown"] })),
    ).toBeNull();
  });
  it("shows different costumes when two players preview the same look", () => {
    let state = previewRoomCostume(room(), host, ["medic", "pilot"]);
    state = previewRoomCostume(state, guest, ["medic", "wizard"]);
    const [first, second] = state.players;
    expect(first && effectiveCostume(first, state.players)).toBe("medic");
    expect(second && effectiveCostume(second, state.players)).toBe("wizard");
  });
});
