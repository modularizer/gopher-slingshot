/** Room difficulty is one stable preset in URLs, gameplay and the shared lobby log. */
import { describe, expect, it } from "vitest";
import { courseAddress, readRoute, roomAddress } from "./roomRouting";
import { difficultyOf, difficultyRules, type Difficulty } from "./roomDifficulty";
import { decodePeerMessage } from "./peerValidation";
import { validEvent } from "./roomEventWire";
import { gameOf } from "./games";
import { publicRoomId } from "./publicLobby";
import { createRoom } from "./room";
import { roomWithDraft } from "./roomRuleQuery";
import { foldRoom, nextEvent, type RoomEventBody } from "./roomLog";
import { settingsEvents } from "./roomSettingsEvents";

const game = { origins: "cities", targets: "world", rounds: 3 };
const host = "hostplayer";
const initial = createRoom("RANCH", host, "Host");
const hello = nextEvent([], host, { kind: "hello", name: "Host", spectator: false }, 1000);
const url = (address: string) => new URL(address, "https://example.test");
const read = (address: string) => readRoute(url(address), "/", () => "RANCH");

function eventFor(difficulty: Difficulty) {
  const next = roomWithDraft(initial, { ...game, difficulty });
  const event = settingsEvents(initial, next)[0];
  if (event?.kind !== "config") throw new Error("Expected lobby config");
  return event;
}

function playLog(...events: RoomEventBody[]) {
  const log = [hello];
  for (const body of events) log.push(nextEvent(log, host, body, 1000 + log.length));
  return foldRoom("RANCH", log);
}

describe("room difficulty", () => {
  it("uses Easy by default and gives each preset its own exact aids", () => {
    expect(difficultyOf(initial)).toBe("easy");
    expect(difficultyOf({})).toBe("easy");
    expect(difficultyOf({ compassRules: { heading: true, map: false } })).toBe("hard");
    expect(difficultyOf({ compassRules: { heading: false, map: false } })).toBe("expert");
    expect(
      difficultyOf({ difficulty: "medium", compassRules: { heading: true, map: false } }),
    ).toBe("medium");
    expect(difficultyRules("easy")).toEqual({
      compass: { heading: true, map: true },
      globe: "reveal",
    });
    expect(difficultyRules("medium")).toEqual({
      compass: { heading: true, map: true },
      globe: "explore",
    });
    expect(difficultyRules("hard")).toEqual({
      compass: { heading: true, map: false },
      globe: "off",
    });
    expect(difficultyRules("expert")).toEqual({
      compass: { heading: false, map: false },
      globe: "off",
    });
  });

  it("round-trips the room and course URLs, and maps old explicit compass segments", () => {
    for (const difficulty of ["easy", "medium", "hard", "expert"] as const) {
      const rules = { ...game, difficulty };
      expect(read(roomAddress("/", "RANCH", rules))).toMatchObject({ code: "RANCH", game: rules });
      expect(read(courseAddress("/", rules, 5))).toMatchObject({ seed: 5, game: rules });
    }
    expect(read("/each/nyc/mc/ROOM")).toMatchObject({ game: { difficulty: "easy" } });
    expect(read("/cities/world/3/NC/ROOM")).toMatchObject({ game: { difficulty: "expert" } });
    expect(read("/cities/world?compass=hc")).toMatchObject({ game: { difficulty: "hard" } });
  });

  it("syncs Medium despite identical compass flags, and blocks changes in an active round", () => {
    const medium = eventFor("medium");
    const expert = eventFor("expert");
    expect(validEvent(nextEvent([hello], host, medium, 1001))).toBe(true);
    const invalid = { ...medium, difficulty: "invented" };
    expect(validEvent({ lc: 2, seq: 2, peer: host, at: 1001, body: invalid })).toBe(false);
    expect(playLog(medium)).toMatchObject({ difficulty: "medium", compassRules: { map: true } });
    const active = playLog(medium, { kind: "start", seed: 41 }, expert);
    expect(active).toMatchObject({
      phase: "aim",
      difficulty: "medium",
      targetIds: playLog(expert, { kind: "start", seed: 41 })?.targetIds,
    });
  });

  it("validates snapshots while accepting legacy rooms without a preset", () => {
    const snapshot = (value: unknown) =>
      decodePeerMessage("GS1:" + JSON.stringify({ kind: "state", value }));
    expect(snapshot(initial)).toMatchObject({ kind: "state" });
    expect(snapshot({ ...initial, difficulty: "expert" })).toMatchObject({
      value: { difficulty: "expert" },
    });
    expect(snapshot({ ...initial, difficulty: false })).toBeNull();
  });

  it("separates public presets and carries difficulty into the private handoff game", () => {
    const medium = { ...game, difficulty: "medium" } as const;
    const expert = { ...game, difficulty: "expert" } as const;
    expect(publicRoomId("PUBLIC-2-5", medium)).not.toBe(publicRoomId("PUBLIC-2-5", expert));
    const state = playLog(eventFor("medium"));
    if (!state) throw new Error("Expected a lobby");
    expect(read(roomAddress("/", "HANDOFF", gameOf(state)))).toMatchObject({
      game: medium,
      code: "HANDOFF",
    });
  });

  it("preserves Medium when an old client supplies just the same compass flags", () => {
    const medium = eventFor("medium");
    const legacy = { ...medium, rounds: 4 };
    delete legacy.difficulty;
    expect(playLog(medium, legacy)).toMatchObject({ rounds: 4, difficulty: "medium" });
    expect(
      playLog(medium, { ...legacy, compassRules: { heading: true, map: false } })?.difficulty,
    ).toBe("hard");
  });
});
