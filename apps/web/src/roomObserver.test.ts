/** Verify lobby and round boundaries for the authoritative observer switch. */
import { submitRoom } from "./roomScoring";
import { describe, expect, it } from "vitest";
import { advanceRoom, claimRoomCostume, createRoom, joinRoom, readyRoom, startRoom } from "./room";
import { decodePeerMessage } from "./peerValidation";
import { setRoomObserver } from "./roomObserver";

const host = "host0001";
const guest = "guest0001";
const shot = {
  launcherId: "planet",
  azimuthDeg: 0,
  elevationDeg: -25,
  power: 0.5,
};

function lobby() {
  return joinRoom(createRoom("OBSERVE1", host, "Host"), guest, "Guest", false);
}

describe("room observer mode", () => {
  it("lets a host observe without giving up room authority and releases a lobby lock", () => {
    const picked = claimRoomCostume(lobby(), host, "pilot");
    const watching = setRoomObserver(picked, host, true);
    expect(watching.hostId).toBe(host);
    expect(watching.players[0]).toMatchObject({
      spectator: true,
      watchOnly: true,
      ready: false,
      costumePreferences: ["pilot"],
    });
    expect(watching.players[0]?.costumeId).toBeUndefined();
    expect(claimRoomCostume(watching, host, "artist")).toBe(watching);
    expect(readyRoom(watching, host, true)).toBe(watching);
    const guestPicked = claimRoomCostume(watching, guest, "pilot");
    const playing = setRoomObserver(guestPicked, host, false);
    expect(playing.players[0]).toMatchObject({
      spectator: false,
      watchOnly: false,
      ready: true,
    });
    expect(playing.players[1]?.costumeId).toBe("pilot");
  });

  it("cannot start with no active players, but a watching host can start for other players", () => {
    const watching = setRoomObserver(lobby(), host, true);
    expect(startRoom(watching, 0).phase).toBe("aim");
    const empty = setRoomObserver(watching, guest, true);
    expect(startRoom(empty, 0)).toBe(empty);
  });

  it("keeps existing shots, reveals when remaining players finish, and can queue a return", () => {
    const aiming = startRoom(lobby(), 0);
    const submitted = submitRoom(aiming, host, shot, 0);
    expect(submitted.results).toHaveLength(1);
    const watching = setRoomObserver(submitted, guest, true);
    expect(watching.phase).toBe("reveal");
    expect(watching.results).toBe(submitted.results);
    const queued = setRoomObserver(watching, guest, false);
    expect(queued.players[1]).toMatchObject({
      spectator: true,
      watchOnly: false,
    });
    const next = advanceRoom(queued);
    expect(next.players[1]).toMatchObject({
      spectator: false,
      watchOnly: false,
    });
    const leaves = setRoomObserver(next, guest, true);
    expect(submitRoom(leaves, guest, shot, next.round)).toBe(leaves);
  });

  it("accepts only well-formed peer observer and departure envelopes", () => {
    const wrap = (value: object): string => "GS1:" + JSON.stringify(value);
    const observing = { kind: "observer", id: guest, observing: true };
    expect(decodePeerMessage(wrap(observing))).toEqual(observing);
    expect(decodePeerMessage(wrap({ ...observing, observing: 1 }))).toBeNull();
    expect(decodePeerMessage(wrap({ ...observing, id: "?" }))).toBeNull();
    expect(decodePeerMessage(wrap({ kind: "depart", id: guest }))).toEqual({
      kind: "depart",
      id: guest,
    });
  });
});
