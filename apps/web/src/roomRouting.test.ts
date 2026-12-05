/** Tests for room URL parsing and room code validation. */
import { describe, expect, it } from "vitest";
import { readRoute, roomAddress, roomPath, validRoomCode } from "./roomRouting";

const url = (path: string): URL => new URL(path, "https://example.test");
const newCode = (): string => "AB23CD45E";

describe("room paths", () => {
  it("creates fresh codes from root only", () => {
    expect(readRoute(url("/"), "/", newCode)).toEqual({
      screen: "room",
      code: "AB23CD45E",
      fresh: true,
    });
    expect(readRoute(url("/gopher-slingshot/"), "/gopher-slingshot/", newCode)).toMatchObject({
      fresh: true,
    });
  });

  it("accepts named rooms and canonicalizes old invitations", () => {
    expect(
      readRoute(url("/gopher-slingshot/friday-night/"), "/gopher-slingshot/", newCode),
    ).toEqual({
      screen: "room",
      code: "FRIDAY-NIGHT",
      fresh: false,
    });
    expect(readRoute(url("/?room=ABC234567"), "/", newCode)).toMatchObject({
      code: "ABC234567",
      fresh: false,
    });
    expect(roomPath("/gopher-slingshot/", "FRIDAY-NIGHT")).toBe("/gopher-slingshot/FRIDAY-NIGHT");
  });

  it("has no solo screen, reserves studio and refuses unsafe path characters", () => {
    expect(readRoute(url("/solo"), "/", () => "NEWROOM")).toEqual({
      screen: "room",
      code: "NEWROOM",
      fresh: true,
    });
    expect(readRoute(url("/?studio=1"), "/", newCode)).toEqual({
      screen: "studio",
    });
    expect(readRoute(url("/first/second"), "/", newCode)).toEqual({
      screen: "invalid",
    });
    expect(validRoomCode("STUDIO")).toBe(false);
    expect(validRoomCode("A".repeat(41))).toBe(false);
  });
  it("routes a phone token separately from a normal player invitation", () => {
    const token = "a1".repeat(16);
    expect(
      readRoute(url("/gopher-slingshot/team#controller=" + token), "/gopher-slingshot/", newCode),
    ).toEqual({
      screen: "controller",
      code: "TEAM",
      token,
    });
    expect(readRoute(url("/team#controller=broken"), "/", newCode)).toEqual({
      screen: "invalid",
    });
  });
});

describe("game paths", () => {
  it("reads /<origins>/<targets>/<room>", () => {
    expect(readRoute(url("/me/stadiums/friday"), "/", newCode)).toEqual({
      screen: "room",
      code: "FRIDAY",
      fresh: false,
      game: { origins: "me", targets: "stadiums" },
    });
    expect(
      readRoute(url("/gopher-slingshot/cities/usa/ABC234/"), "/gopher-slingshot/", newCode),
    ).toMatchObject({ code: "ABC234", game: { origins: "cities", targets: "usa" } });
  });

  it("starts a fresh room from /<origins>/<targets>", () => {
    expect(readRoute(url("/me/cities"), "/", newCode)).toEqual({
      screen: "room",
      code: "AB23CD45E",
      fresh: true,
      game: { origins: "me", targets: "cities" },
    });
  });

  it("refuses unknown games and bad room codes", () => {
    expect(readRoute(url("/moon/stadiums/room"), "/", newCode)).toEqual({ screen: "invalid" });
    expect(readRoute(url("/me/stadiums/bad%20code"), "/", newCode)).toEqual({ screen: "invalid" });
  });

  it("builds game paths", () => {
    const game = { origins: "me", targets: "stadiums" } as const;
    expect(roomPath("/", "ROOM", game)).toBe("/me/stadiums/ROOM");
    expect(roomPath("/", "ROOM")).toBe("/ROOM");
  });
});

const pages = "/gopher-slingshot/";

describe("rounds and the GitHub Pages base", () => {
  it("reads /<origins>/<destinations>/<rounds>/<room> under the project base", () => {
    expect(readRoute(url("/gopher-slingshot/me/stadiums/5/friday"), pages, newCode)).toEqual({
      screen: "room",
      code: "FRIDAY",
      fresh: false,
      game: { origins: "me", targets: "stadiums", rounds: 5 },
    });
  });

  it("keeps three segments meaning origins, destinations, room, even for an all-digit room", () => {
    expect(readRoute(url("/gopher-slingshot/me/usa/5"), pages, newCode)).toMatchObject({
      code: "5",
      game: { origins: "me", targets: "usa" },
    });
  });

  it("refuses rounds out of range", () => {
    expect(readRoute(url("/me/usa/0/room"), "/", newCode)).toEqual({ screen: "invalid" });
    expect(readRoute(url("/me/usa/11/room"), "/", newCode)).toEqual({ screen: "invalid" });
    expect(readRoute(url("/me/usa/x/room"), "/", newCode)).toEqual({ screen: "invalid" });
  });

  it("redirects a bare room to the full default address under the base", () => {
    expect(roomAddress(pages, "FRIDAY")).toBe("/gopher-slingshot/me/world/5/hc/FRIDAY");
    expect(roomAddress(pages, "PUBLIC-2-5")).toBe("/gopher-slingshot/me/world/5/hc/PUBLIC-2-5");
    expect(roomAddress("/", "ROOM", { origins: "cities", targets: "usa" })).toBe(
      "/cities/usa/5/hc/ROOM",
    );
    expect(roomAddress("/", "ROOM", { origins: "each", targets: "nyc" })).toBe("/each/nyc/hc/ROOM");
  });

  it("reads a lowercase public room and builds paths from the base only", () => {
    expect(readRoute(url("/gopher-slingshot/public-2-5"), pages, newCode)).toEqual({
      screen: "room",
      code: "PUBLIC-2-5",
      fresh: false,
    });
    expect(roomPath(pages, "ROOM", { origins: "me", targets: "usa", rounds: 3 })).toBe(
      "/gopher-slingshot/me/usa/3/ROOM",
    );
  });
});

describe("the compass segment", () => {
  it("reads nc, hc and hmc after the rounds, or alone, ahead of the room", () => {
    expect(readRoute(url("/me/usa/3/hmc/room"), "/", newCode)).toMatchObject({
      code: "ROOM",
      game: { origins: "me", targets: "usa", rounds: 3, compass: "hmc" },
    });
    expect(readRoute(url("/me/usa/nc/room"), "/", newCode)).toMatchObject({
      game: { compass: "nc" },
    });
    expect(readRoute(url("/each/nyc/HC/room"), "/", newCode)).toMatchObject({
      game: { origins: "each", targets: "nyc", compass: "hc" },
    });
  });

  it("refuses an unknown word or a doubled option between the game and the room", () => {
    expect(readRoute(url("/me/usa/xyz/room"), "/", newCode)).toEqual({ screen: "invalid" });
    expect(readRoute(url("/me/usa/hc/hc/room"), "/", newCode)).toEqual({ screen: "invalid" });
    expect(readRoute(url("/me/usa/hc/5/room"), "/", newCode)).toEqual({ screen: "invalid" });
  });

  it("makes a bare room's default address carry hc", () => {
    expect(roomAddress("/", "ROOM")).toBe("/me/world/5/hc/ROOM");
    expect(roomAddress("/", "ROOM", { origins: "me", targets: "usa", compass: "nc" })).toBe(
      "/me/usa/5/nc/ROOM",
    );
  });
});
