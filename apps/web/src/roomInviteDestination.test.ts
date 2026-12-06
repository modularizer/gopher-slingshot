/** Room entry accepts normalized codes and only this game's actual invite links. */
import { describe, expect, it } from "vitest";
import { roomInviteDestination } from "./roomInviteDestination";

describe("room invite destinations", () => {
  const origin = "https://example.test";
  const base = "/gopher/";
  const destination = (input: string) => roomInviteDestination(input, base, origin);

  it("normalizes a typed room code", () => {
    expect(destination("  friday-night ")).toBe("/gopher/FRIDAY-NIGHT");
  });

  it("preserves the signed-in site's full invite route and settings", () => {
    const invite = origin + base + "cities/world/hmc/FRIDAY?watch=1";
    expect(destination(invite)).toBe(invite);
  });

  it("does not navigate to unrelated QR codes, controller QR codes, or new-game links", () => {
    expect(destination("javascript:alert(1)")).toBeUndefined();
    expect(destination("https://other.test/gopher/FRIDAY")).toBeUndefined();
    expect(destination(origin + "/another/FRIDAY")).toBeUndefined();
    expect(destination(origin + base + "me/world")).toBeUndefined();
    expect(
      destination(origin + base + "FRIDAY#controller=0123456789abcdef0123456789abcdef"),
    ).toBeUndefined();
  });
});
