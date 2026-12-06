/** Public game shares start on the homepage and must never carry a room or its settings. */
import { describe, expect, it } from "vitest";
import { gameShareUrl } from "./gameShareUrl";
import { readRoute } from "./roomRouting";

describe("general game links", () => {
  it.each(["/", "/gopher-slingshot/"])("keeps only the deployment homepage at %s", (base) => {
    const lobby = new URL(
      base + "me/world/5/easy/PRIVATE123?other=1#controller",
      "https://example.test",
    );
    const home = new URL(gameShareUrl(base, lobby.origin));
    expect(home.href).toBe(`https://example.test${base}`);
    expect(
      readRoute(home, base, () => {
        throw new Error("The home screen should not create a room");
      }),
    ).toEqual({ screen: "home" });
    expect(gameShareUrl(base + "?room=PRIVATE123#controller", lobby.origin)).toBe(home.href);
  });
});
