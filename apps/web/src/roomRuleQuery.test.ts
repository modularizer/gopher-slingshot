/** Advanced builder options are portable and replay into normal multiplayer room state. */
import { describe, expect, it } from "vitest";
import { createRoom } from "./room";
import { foldRoom, nextEvent, type RoomEvent } from "./roomLog";
import { readRoomRules, roomWithDraft, writeRoomRules, type RoomRuleDraft } from "./roomRuleQuery";
import { settingsEvents } from "./roomSettingsEvents";
import { readRoute, roomQuery } from "./roomRouting";

const rules: RoomRuleDraft = {
  originId: "geo:virtual:45.00000:-120.00000:5.0",
  turnSeconds: 30,
  roundGlobeMode: "simultaneous",
  resultDelays: { globeSeconds: 3, podiumSeconds: 5 },
  placeDisplay: { target: "pano", origin: "name" },
  blind: false,
  toleranceDegrees: 0.5,
};

describe("advanced room builder rules", () => {
  it("writes nondefault settings to the link and applies them through the shared log", () => {
    const search = roomQuery({ rules, seed: 42, solo: true });
    const link = new URL("https://example.test/game/cities/world/3/medium/LEAP" + search);
    const route = readRoute(link, "/game/", () => "UNUSED");
    expect(route).toMatchObject({ screen: "room", rules, seed: 42, solo: true });
    if (route.screen !== "room") throw new Error("Expected a room");
    const host = "host-test";
    const original = createRoom(route.code, host, "Host");
    const configured = roomWithDraft(original, route.game, route.rules);
    const log: RoomEvent[] = [
      nextEvent([], host, { kind: "hello", name: "Host", spectator: false }, 1000),
    ];
    for (const event of settingsEvents(original, configured)) {
      log.push(nextEvent(log, host, event, 1000 + log.length));
    }
    expect(foldRoom(route.code, log)).toMatchObject({
      ...rules,
      difficulty: "medium",
      compassRules: { heading: true, map: true },
      rounds: 3,
      allowPlayerOrigins: false,
    });
  });

  it("keeps automatic podium timing when only the globe hold is set", () => {
    expect(readRoomRules(new URLSearchParams("globe=3"))).toEqual({
      resultDelays: { globeSeconds: 3, podiumSeconds: "auto" },
    });
    expect(readRoomRules(new URLSearchParams("podium=15"))).toEqual({
      resultDelays: { globeSeconds: 10, podiumSeconds: 15 },
    });
  });

  it("rejects malformed or default settings and ignores private rules for public rooms", () => {
    expect(
      readRoomRules(
        new URLSearchParams("origin=not-a-place&turn=10&shots=all&globe=0&tolerance=Infinity"),
      ),
    ).toBeUndefined();
    const params = new URLSearchParams();
    writeRoomRules(params, { blind: true, toleranceDegrees: 1, turnSeconds: 0 });
    expect(params.toString()).toBe("");
    const route = readRoute(
      new URL("https://example.test/me/world/5/hc/PUBLIC-1-5?turn=30&scores=live"),
      "/",
      () => "UNUSED",
    );
    expect(route).toMatchObject({ screen: "room", code: "PUBLIC-1-5" });
    expect(route).not.toHaveProperty("rules");
  });
});
