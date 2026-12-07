/** Lobby names follow the actual wardrobe and release old disambiguation as it clears. */
import { describe, expect, it } from "vitest";
import {
  claimRoomCostume,
  createRoom,
  joinRoom,
  previewRoomCostume,
  renameRoomPlayer,
} from "./room";
import { setRoomObserver } from "./roomObserver";

describe("lobby names", () => {
  it("never generates Gus 2 from a character's name", () => {
    const hostOnGus = claimRoomCostume(createRoom("NAMES", "host", "Gopher"), "host", "engineer");
    const joined = joinRoom(hostOnGus, "guest", "Gus", false);
    expect(joined.players.map(({ name }) => name)).toEqual(["Gus", "Gus"]);
    expect(claimRoomCostume(joined, "guest", "engineer")).toBe(joined);
    const changed = claimRoomCostume(joined, "host", "classic");
    expect(changed.players.map(({ name }) => name)).toEqual(["Jerry", "Gus"]);
    const adopted = claimRoomCostume(changed, "guest", "engineer");
    expect(adopted.players.map(({ costumeId }) => costumeId)).toEqual(["classic", "engineer"]);
  });

  it("removes a typed nickname's temporary suffix after the name frees up", () => {
    const joined = joinRoom(createRoom("NAMES", "host", "Sam"), "guest", "Sam", false);
    expect(joined.players.map(({ name }) => name)).toEqual(["Sam", "Sam 2"]);
    const unrelated = claimRoomCostume(joined, "guest", "wizard");
    expect(unrelated.players.map(({ name }) => name)).toEqual(["Sam", "Sam 2"]);
    const renamed = renameRoomPlayer(unrelated, "host", "Milo");
    expect(renamed.players.map(({ name }) => name)).toEqual(["Milo", "Sam"]);
    const written = renameRoomPlayer(unrelated, "guest", "Sam 2");
    expect(renameRoomPlayer(written, "host", "Milo").players[1]?.name).toBe("Sam 2");
  });

  it("updates both automatic names when observing changes character ownership", () => {
    const joined = joinRoom(createRoom("NAMES", "host", "Gopher"), "guest", "Gopher", false);
    const hostOnGus = claimRoomCostume(joined, "host", "engineer");
    const guestReady = previewRoomCostume(hostOnGus, "guest", ["pilot"]);
    expect(guestReady.players.map(({ name }) => name)).toEqual(["Gus", "Frank"]);
    const spectator = setRoomObserver(guestReady, "host", true);
    expect(spectator.players.map(({ name }) => name)).toEqual(["Spectator", "Frank"]);
    const claimed = claimRoomCostume(spectator, "guest", "engineer");
    expect(claimed.players.map(({ name }) => name)).toEqual(["Spectator", "Gus"]);
  });
});
