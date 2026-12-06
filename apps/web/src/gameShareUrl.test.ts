/** Game shares always create a fresh room instead of inheriting a room, query, or invite token. */
import { describe, expect, it } from "vitest";
import { gameShareUrl } from "./gameShareUrl";
import { readRoute } from "./roomRouting";

describe("general game links", () => {
  it.each(["/", "/gopher-slingshot/"])("starts a distinct room for each opening at %s", (base) => {
    const lobby = new URL(
      base + "me/world/5/easy/PRIVATE123?other=1#controller",
      "https://example.test",
    );
    const address = new URL(gameShareUrl(base, lobby.origin));
    expect(address.href).toBe(`https://example.test${base}me/world`);
    expect(readRoute(address, base, () => "FIRST1234")).toMatchObject({
      screen: "room",
      code: "FIRST1234",
      fresh: true,
    });
    expect(readRoute(address, base, () => "OTHER2345")).toMatchObject({
      screen: "room",
      code: "OTHER2345",
      fresh: true,
    });
  });
});
