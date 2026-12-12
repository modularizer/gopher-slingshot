/** Offline-only routing never joins an online room or starts a phone-pairing session. */
import { describe, expect, it } from "vitest";
import { localRoomRoute } from "./offlineRoom";
import { readRoute, type AppRoute } from "./roomRouting";

const next = () => "SOLOCAL";
const read = (path: string) => readRoute(new URL("https://example.test" + path), "/", next);

describe("offline-only room routing", () => {
  it("turns a named invitation into a separate local course with the same seed and settings", () => {
    const invite = read("/cities/world/3/easy/FRIDAY?seed=0000002a&turn=40");
    if (invite.screen !== "room") throw new Error("Expected valid invitation");
    const offline = localRoomRoute(invite, next);
    expect(offline).toEqual({ ...invite, code: "SOLOCAL", solo: true, fresh: true });
  });

  it("keeps an explicit solo link's room identity across reloads", () => {
    const solo = read("/cities/world/3/easy/SOLO-ROOM?solo=1");
    expect(localRoomRoute(solo, next)).toEqual(solo);
  });

  it("keeps network-only public and controller screens out of offline-only mode", () => {
    const controller: AppRoute = { screen: "controller", code: "FRIDAY", token: "pair" };
    expect(localRoomRoute(controller, next)).toEqual({ screen: "home" });
    expect(localRoomRoute({ screen: "public" }, next)).toEqual({ screen: "home" });
  });
});
