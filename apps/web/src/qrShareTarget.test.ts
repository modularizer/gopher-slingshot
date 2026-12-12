/** A deploy-subdirectory homepage must not leak the current room or scan details. */
import { describe, expect, it } from "vitest";
import { qrShareTarget } from "./qrShareTarget";

describe("QR link selection", () => {
  const origin = "https://example.test";
  const base = "/gopher-slingshot/";
  const room = origin + base + "cities/world/5/easy/JERRY42?difficulty=easy";
  it("defaults to the exact room invite inside a room", () => {
    expect(qrShareTarget(room, false, base, origin)).toMatchObject({
      url: room,
      alt: "Room sharing QR code",
    });
  });
  it("switches to the deployment homepage and does the same on the landing page", () => {
    const expected = { url: origin + base, alt: "Game homepage QR code" };
    expect(qrShareTarget(room, true, base + "?room=JERRY42#controller", origin)).toMatchObject(
      expected,
    );
    expect(qrShareTarget(undefined, false, base, origin)).toMatchObject(expected);
  });
});
