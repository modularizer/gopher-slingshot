/** Public activity uses actual waiters above joinable defaults, and never exposes private codes. */
import { describe, expect, it } from "vitest";
import { publicGameLinks } from "./publicGameLinks";

const base = "/gopher-slingshot/";

describe("public games in online activity", () => {
  it("immediately lists all five built-in public games before counts arrive", () => {
    const games = publicGameLinks(base, []);
    expect(games).toHaveLength(5);
    expect(games[0]).toMatchObject({
      name: "2 players",
      href: base + "public-2-2",
      waiting: 0,
    });
  });

  it("lists occupied lobbies first and deduplicates their built-in route", () => {
    const standard = "me/world/5/easy/PUBLIC-2-4";
    const custom = "cities/world/3/easy/FRIENDS-PUBLIC";
    const links = publicGameLinks(base, [
      { path: standard, count: 2 },
      { path: custom, count: 1 },
      { path: custom, count: 1 },
      { path: "cities/world/3/easy/PRIVATE", count: 4 },
      { path: "https://example.org/PUBLIC-2-4", count: 100 },
    ]);
    expect(links).toHaveLength(6);
    expect(links[0]).toMatchObject({ href: base + standard, waiting: 2, name: "2–4 players" });
    expect(links[1]).toMatchObject({ href: base + custom, waiting: 1, name: "FRIENDS-PUBLIC" });
    expect(links.some((link) => link.href === base + "public-2-4")).toBe(false);
  });
});
