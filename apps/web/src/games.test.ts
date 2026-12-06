/** Game names, addresses and the room settings behind them. */
import { describe, expect, it } from "vitest";
import { gameName, gameOf, gamePath, parseGame, settingsFor } from "./games";

describe("games", () => {
  it("parses two known segments in any case", () => {
    expect(parseGame("me", "stadiums")).toEqual({ origins: "me", targets: "stadiums" });
    expect(parseGame("CITIES", "Stadiums")).toEqual({ origins: "cities", targets: "stadiums" });
    expect(parseGame("me", "cities")).toEqual({ origins: "me", targets: "cities" });
  });

  it("refuses unknown origins or targets", () => {
    expect(parseGame("moon", "stadiums")).toBeUndefined();
    expect(parseGame("me", "moon")).toBeUndefined();
  });

  it("round-trips through a path and room settings", () => {
    const game = { origins: "cities", targets: "usa" } as const;
    expect(gamePath(game)).toBe("cities/usa");
    const settings = settingsFor(game, "photo-times-square");
    expect(settings).toEqual({
      modeId: "usa",
      allowPlayerOrigins: false,
      originId: "photo-times-square",
    });
    expect(gameOf(settings)).toEqual({ ...game, difficulty: "easy" });
  });

  it("replaces an origin that is not a city spot when the game uses shared origins", () => {
    const settings = settingsFor({ origins: "cities", targets: "world" }, "geo:gps:1:2:0");
    expect(settings.originId.startsWith("photo-")).toBe(true);
  });

  it("names a game for people", () => {
    expect(gameName({ origins: "me", targets: "stadiums" })).toBe(
      "Your location → Baseball Stadiums",
    );
  });
});
