/** The builder options survive links, public handoff identity, and room replay rules. */
import { describe, expect, it } from "vitest";
import { createRoom, startRoom, validSubmission } from "./room";
import { readRoute, roomAddress, courseAddress } from "./roomRouting";
import { foldRoom, nextEvent, type RoomEvent } from "./roomLog";
import { roomWithDraft } from "./roomRuleQuery";
import { settingsEvents } from "./roomSettingsEvents";
import { gameOf, type Game } from "./games";
import { publicRoomId } from "./publicLobby";
import { parseControlSegment, restrictElevation } from "./roomControls";

const game: Game = { origins: "cities", targets: "world-mix", difficulty: "medium", rounds: 5 };
const shot = { launcherId: "planet", azimuthDeg: 58, elevationDeg: 23, power: 0.6 };
const host = "host-123456";

describe("main setup controls", () => {
  it("keeps legacy paths unchanged and isolates public lobbies that pick different rules", () => {
    expect(roomAddress("/", "ABC", game)).toBe("/cities/world-mix/5/medium/ABC");
    const chosen = { ...game, shotMode: "dig", compassAllowed: false } satisfies Game;
    const address = roomAddress("/", "ABC", chosen);
    expect(address).toBe("/cities/world-mix/5/medium~dig~nocompass/ABC");
    expect(readRoute(new URL("https://example.test" + address), "/", () => "NEW")).toMatchObject({
      game: chosen,
    });
    const course = new URL("https://example.test" + courseAddress("/", chosen, 42));
    expect(readRoute(course, "/", () => "NEW")).toMatchObject({ game: chosen, seed: 42 });
    expect(publicRoomId("PUBLIC-2-4", game)).not.toBe(publicRoomId("PUBLIC-2-4", chosen));
    expect(parseControlSegment("medium~compass~nocompass")).toBeUndefined();
    expect(parseControlSegment("easy~launch~dig")).toBeUndefined();
  });

  it.each(["both", "launch", "dig"] as const)("enforces %s in the room log", (shotMode) => {
    const base = createRoom("RULES", host, "Host");
    const configured = roomWithDraft(base, { ...game, shotMode, compassAllowed: false });
    const log: RoomEvent[] = [
      nextEvent([], host, { kind: "hello", name: "Host", spectator: false }, 1000),
    ];
    for (const body of settingsEvents(base, configured)) log.push(nextEvent(log, host, body, 1001));
    const room = foldRoom(base.code, log);
    if (!room) throw Error("Missing lobby");
    expect(gameOf(room).compassAllowed).toBe(false);
    const live = startRoom(room, 4, 1002);
    expect(validSubmission(live, host, shot, 0)).toBe(shotMode !== "dig");
    expect(validSubmission(live, host, { ...shot, elevationDeg: -25 }, 0)).toBe(
      shotMode !== "launch",
    );
    expect(validSubmission(live, host, { ...shot, elevationDeg: Infinity }, 0)).toBe(false);
  });

  it("keeps controller elevation in the selected mode without changing unrestricted aim", () => {
    expect(restrictElevation("both", -18)).toBe(-18);
    expect(restrictElevation("launch", -18)).toBe(0);
    expect(restrictElevation("dig", 30)).toBeLessThan(0);
  });
});
