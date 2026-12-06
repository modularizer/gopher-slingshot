/** Tests for room URL parsing and room code validation. */
import { describe, expect, it } from "vitest";
import {
  courseAddress,
  pastedLink,
  readRoute,
  roomAddress,
  roomPath,
  roomQuery,
  validRoomCode,
} from "./roomRouting";

const url = (path: string): URL => new URL(path, "https://example.test");
const newCode = (): string => "AB23CD45E";

describe("room paths", () => {
  it("shows the room chooser at the base URL without generating a room code", () => {
    const unexpectedCode = (): never => {
      throw new Error("The chooser does not create a room");
    };
    expect(readRoute(url("/"), "/", unexpectedCode)).toEqual({ screen: "home" });
    expect(readRoute(url("/gopher-slingshot/"), "/gopher-slingshot/", unexpectedCode)).toEqual({
      screen: "home",
    });
    expect(readRoute(url("/me/world"), "/", newCode)).toMatchObject({
      screen: "room",
      code: "AB23CD45E",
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

  it("opens /solo as an offline room, reserves studio and refuses unsafe path characters", () => {
    expect(readRoute(url("/solo"), "/", () => "NEWROOM")).toEqual({
      screen: "room",
      code: "NEWROOM",
      fresh: true,
      solo: true,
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
  it("opens the shareable guide under the Pages subpath without creating a room", () => {
    const unexpectedRoom = (): string => {
      throw new Error("Guide requested a room");
    };
    expect(
      readRoute(url("/gopher-slingshot/?guide=1"), "/gopher-slingshot/", unexpectedRoom),
    ).toEqual({ screen: "guide" });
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
    expect(roomAddress(pages, "FRIDAY")).toBe("/gopher-slingshot/me/world/5/easy/FRIDAY");
    expect(roomAddress(pages, "PUBLIC-2-5")).toBe("/gopher-slingshot/me/world/5/easy/PUBLIC-2-5");
    expect(roomAddress("/", "ROOM", { origins: "cities", targets: "usa" })).toBe(
      "/cities/usa/5/easy/ROOM",
    );
    expect(roomAddress("/", "ROOM", { origins: "each", targets: "nyc" })).toBe(
      "/each/nyc/easy/ROOM",
    );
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

describe("the difficulty segment", () => {
  it("reads nc, hc and hmc after the rounds, or alone, ahead of the room", () => {
    expect(readRoute(url("/me/usa/3/hmc/room"), "/", newCode)).toMatchObject({
      code: "ROOM",
      game: { origins: "me", targets: "usa", rounds: 3, difficulty: "easy" },
    });
    expect(readRoute(url("/me/usa/nc/room"), "/", newCode)).toMatchObject({
      game: { difficulty: "expert" },
    });
    expect(readRoute(url("/each/nyc/HC/room"), "/", newCode)).toMatchObject({
      game: { origins: "each", targets: "nyc", difficulty: "hard" },
    });
  });

  it("refuses an unknown word or a doubled option between the game and the room", () => {
    expect(readRoute(url("/me/usa/xyz/room"), "/", newCode)).toEqual({ screen: "invalid" });
    expect(readRoute(url("/me/usa/hc/hc/room"), "/", newCode)).toEqual({ screen: "invalid" });
    expect(readRoute(url("/me/usa/hc/5/room"), "/", newCode)).toEqual({ screen: "invalid" });
  });

  it("makes a bare room's default address carry Easy", () => {
    expect(roomAddress("/", "ROOM")).toBe("/me/world/5/easy/ROOM");
    expect(roomAddress("/", "ROOM", { origins: "me", targets: "usa", compass: "nc" })).toBe(
      "/me/usa/5/expert/ROOM",
    );
  });

  describe("course seeds, solo rooms and daily challenges", () => {
    const code = () => "NEWROOM";
    const noon = new Date("2026-12-05T12:00:00Z");

    it("reads a hex course seed from any room address and ignores a bad one", () => {
      expect(readRoute(url("/me/world?seed=1A2b3c4d"), "/", code)).toMatchObject({
        fresh: true,
        seed: 0x1a2b3c4d,
      });
      expect(readRoute(url("/me/world/5/ROOM?seed=ff"), "/", code)).toMatchObject({ seed: 255 });
      expect(readRoute(url("/me/world?seed=xyz"), "/", code)).not.toHaveProperty("seed");
      expect(readRoute(url("/me/world?seed=123456789"), "/", code)).not.toHaveProperty("seed");
    });

    it("marks ?solo=1 on game, plain and legacy addresses, but never a public room", () => {
      expect(readRoute(url("/me/world?solo=1"), "/", code)).toMatchObject({ solo: true });
      expect(readRoute(url("/me/world/5/ROOM?solo=1"), "/", code)).toMatchObject({
        code: "ROOM",
        fresh: false,
        solo: true,
      });
      expect(readRoute(url("/?solo=1"), "/", code)).toMatchObject({ fresh: true, solo: true });
      expect(readRoute(url("/me/world/5/ROOM"), "/", code)).not.toHaveProperty("solo");
      expect(readRoute(url("/me/world/5/PUBLIC-2-4?solo=1"), "/", code)).toEqual({
        screen: "invalid",
      });
    });

    it("builds a course link and room query that read back the same", () => {
      const game = { origins: "me", targets: "mountains", rounds: 5 };
      expect(courseAddress("/", game, 0x2a)).toBe(
        "/me/mountains?rounds=5&difficulty=easy&seed=0000002a",
      );
      expect(roomQuery({ seed: 0x2a, solo: true })).toBe("?solo=1&seed=0000002a");
      expect(roomQuery({})).toBe("");
      expect(
        readRoute(url("/me/mountains?rounds=5&compass=hc&seed=0000002a"), "/", code),
      ).toMatchObject({ fresh: true, game: { ...game, difficulty: "hard" }, seed: 0x2a });
      expect(readRoute(url("/me/mountains?rounds=11&seed=1"), "/", code)).toEqual({
        screen: "invalid",
      });
    });

    it("opens /daily as /daily-1 with that day's seeded game", () => {
      const first = readRoute(url("/daily"), "/", code, noon);
      expect(first).toEqual(readRoute(url("/daily-1"), "/", code, noon));
      expect(first).toMatchObject({
        screen: "room",
        fresh: true,
        daily: { date: "2026-12-05", number: 1 },
        game: { origins: "cities", rounds: 5 },
      });
      const other = readRoute(url("/daily-2"), "/", code, noon);
      expect(other).toMatchObject({ daily: { number: 2 } });
      expect(other).not.toMatchObject({ seed: (first as { seed: number }).seed });
    });

    it("takes the day from ?date= and refuses a bad day or number", () => {
      expect(readRoute(url("/daily-3?date=2026-01-02"), "/", code, noon)).toMatchObject({
        daily: { date: "2026-01-02", number: 3 },
      });
      expect(readRoute(url("/daily-3?date=2026-02-30"), "/", code, noon)).toEqual({
        screen: "invalid",
      });
      expect(readRoute(url("/daily-0"), "/", code, noon)).toEqual({ screen: "invalid" });
      expect(readRoute(url("/daily-1000"), "/", code, noon)).toEqual({ screen: "invalid" });
      expect(readRoute(url("/daily-2?solo=1"), "/", code, noon)).toMatchObject({ solo: true });
    });
  });

  describe("recap pages", () => {
    const code = () => "NEWROOM";
    const query =
      "v=1&n=Jerry&t=1&k=0000002a&s=paris_photo-times-square_grass_90_30_0.5~mt-fuji_photo-times-square_grass_10_30_0.5";

    it("opens /recap?... as a recap and refuses a broken one", () => {
      const route = readRoute(url("/recap?" + query), "/", code);
      expect(route).toMatchObject({ screen: "recap", recap: { name: "Jerry", tolerance: 1 } });
      expect(readRoute(url("/recap"), "/", code)).toEqual({ screen: "invalid" });
      expect(readRoute(url("/recap?" + query.replace("v=1", "v=9")), "/", code)).toEqual({
        screen: "invalid",
      });
    });

    it("never offers RECAP or DAILY as room codes", () => {
      expect(validRoomCode("RECAP")).toBe(false);
      expect(validRoomCode("DAILY")).toBe(false);
    });
  });
});

describe("pasted links", () => {
  it("returns a full http or https link, trimmed", () => {
    expect(pastedLink("  https://modu2:9005/me/world/5/hc/6MNA?c=classic \n")).toBe(
      "https://modu2:9005/me/world/5/hc/6MNA?c=classic",
    );
    expect(pastedLink("http://localhost:5173/ABCD")).toBe("http://localhost:5173/ABCD");
  });

  it("ignores room codes, bare hosts and non-web schemes", () => {
    expect(pastedLink("AB23")).toBeUndefined();
    expect(pastedLink("modu2:9005/ABCD")).toBeUndefined();
    expect(pastedLink("javascript:alert(1)")).toBeUndefined();
    expect(pastedLink("data:text/html,hi")).toBeUndefined();
    expect(pastedLink("https://")).toBeUndefined();
  });
});
