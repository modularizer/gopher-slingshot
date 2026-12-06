/** Everyone's-locations games: shared positions, one round per location, one destination. */
import { describe, expect, it } from "vitest";
import { gameOf, parseGame, settingsFor } from "./games";
import { coordinateOrigin } from "./launchOrigins";
import { eachModeId } from "./locations";
import { createRoom, joinRoom, shareRoomLocation, startRoom, type RoomState } from "./room";
import { eachPlan, sharedLocationId } from "./roomEach";
import { roundOrigin } from "./roomOrigins";

const spot = (lat: number, lon: number): string =>
  coordinateOrigin("virtual", { latitudeDeg: lat, longitudeDeg: lon, heightMeters: 0 })?.id ?? "";
const denver = spot(39.739, -104.99);
const austin = spot(30.267, -97.743);
const brooklyn = spot(40.678, -73.944);

function lobby(modeId = eachModeId("nyc")): RoomState {
  let room = createRoom("EACH", "aa", "Ada");
  room = joinRoom(room, "bb", "Bo", false);
  room = joinRoom(room, "cc", "Cy", false);
  return { ...room, modeId, allowPlayerOrigins: false };
}

describe("shared locations", () => {
  it("rounds a shared position to about 110 m and drops the height", () => {
    const id = sharedLocationId("geo:gps:47.62051:-122.34931:12.5");
    expect(id).toBe("geo:gps:47.62100:-122.34900:0.0");
    expect(sharedLocationId("nope")).toBeUndefined();
  });

  it("is recorded only in the lobby, for a real player", () => {
    const room = shareRoomLocation(lobby(), "aa", denver);
    expect(room.players.find((p) => p.id === "aa")?.locationId).toBe(denver);
    expect(shareRoomLocation(room, "ghost", austin)).toBe(room);
    expect(shareRoomLocation({ ...room, phase: "aim" }, "bb", austin).players[1]?.locationId).toBe(
      undefined,
    );
  });
});

describe("each-location matches", () => {
  it("cannot start before anyone shares a location", () => {
    expect(eachPlan(lobby())).toBeUndefined();
    const room = lobby();
    expect(startRoom(room, 1)).toBe(room);
  });

  it("plays one round per shared location, all at the one destination", () => {
    let room = lobby();
    room = shareRoomLocation(room, "aa", denver);
    room = shareRoomLocation(room, "bb", austin);
    const started = startRoom(room, 7);
    expect(started.phase).toBe("aim");
    expect(started.rounds).toBe(2);
    expect(started.targetIds).toEqual(["nyc", "nyc"]);
    expect(started.roundOriginIds).toEqual([denver, austin]);
    expect(roundOrigin(started)).toBe(denver);
  });

  it("skips a location sitting on top of the destination", () => {
    let room = lobby();
    room = shareRoomLocation(room, "aa", brooklyn);
    room = shareRoomLocation(room, "bb", denver);
    expect(eachPlan(room)?.originIds).toEqual([denver]);
  });

  it("ignores spectators", () => {
    let room = shareRoomLocation(lobby(), "aa", denver);
    room = {
      ...room,
      players: room.players.map((p) => (p.id === "aa" ? { ...p, spectator: true } : p)),
    };
    expect(eachPlan(room)).toBeUndefined();
  });
});

describe("each games in the address", () => {
  it("names one destination and maps to a per-destination room mode", () => {
    const game = parseGame("each", "nyc");
    expect(game).toEqual({ origins: "each", targets: "nyc" });
    expect(parseGame("each", "stadiums")).toBeUndefined();
    const settings = settingsFor({ origins: "each", targets: "nyc" }, "photo-times-square");
    expect(settings.modeId).toBe("each-nyc");
    expect(settings.allowPlayerOrigins).toBe(false);
    expect(gameOf(settings)).toEqual({ origins: "each", targets: "nyc", difficulty: "easy" });
  });
});
