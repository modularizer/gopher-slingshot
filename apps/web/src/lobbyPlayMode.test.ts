/** Room mode is an origin policy, not a screen-size rule or a change to an existing course. */
import { describe, expect, it } from "vitest";
import { gameOf } from "./games";
import {
  chooseLobbyPlayMode,
  defaultLobbyGame,
  gameWithPlayMode,
  lobbyPlayMode,
} from "./lobbyPlayMode";
import { createRoom } from "./room";
import { readRoute, roomAddress } from "./roomRouting";

describe("lobby play mode", () => {
  it("defaults by device class rather than the viewport or available motion API", () => {
    expect(defaultLobbyGame("Mozilla/5.0 (iPhone; CPU iPhone OS 18_5)", 5).origins).toBe("me");
    expect(
      defaultLobbyGame("Mozilla/5.0 (Linux; Android 15; Pixel 8) Chrome/131 Mobile", 5).origins,
    ).toBe("me");
    expect(defaultLobbyGame("Mozilla/5.0 (iPad; CPU OS 18_5)", 5).origins).toBe("me");
    expect(defaultLobbyGame("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 5).origins).toBe("me");
    expect(defaultLobbyGame("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 5).origins).toBe("cities");
    expect(defaultLobbyGame("Mozilla/5.0 (X11; Linux x86_64)", 0).origins).toBe("cities");
  });

  it("retains the chosen collection, round count, and difficulty when sharing or switching", () => {
    const room = {
      ...createRoom("MASK", "host", "Jerry"),
      modeId: "stadiums",
      rounds: 3,
      turnSeconds: 30 as const,
    };
    const cities = chooseLobbyPlayMode(room, "city-to-city");
    expect(cities).toMatchObject({ modeId: "stadiums", rounds: 3, turnSeconds: 30 });
    expect(lobbyPlayMode(gameOf(cities))).toBe("city-to-city");
    const path = roomAddress("/", room.code, gameOf(cities));
    expect(path).toMatch(/^\/cities\/stadiums\/3\//);
    expect(readRoute(new URL(path, "https://example.com"), "/", () => "NEW")).toMatchObject({
      screen: "room",
      code: "MASK",
      fresh: false,
      game: { origins: "cities", targets: "stadiums", rounds: 3 },
    });
    const here = chooseLobbyPlayMode(cities, "from-here");
    expect(gameOf(here)).toMatchObject({ origins: "me", targets: "stadiums", rounds: 3 });
  });

  it("keeps everyone’s-location games intact until actually changing mode", () => {
    const game = { origins: "each", targets: "paris" };
    expect(gameWithPlayMode(game, "from-here")).toBe(game);
    expect(gameWithPlayMode(game, "city-to-city")).toEqual({ origins: "cities", targets: "world" });
  });
});
