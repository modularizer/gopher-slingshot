/** Lobby presets synchronize through the existing room configuration and start events. */
import { describe, expect, it } from "vitest";
import { dailyCourse, playsDaily } from "./dailyCourse";
import { chooseLobbyCourse, dailySeed } from "./lobbyCourse";
import { createRoom, configureRoom } from "./room";
import { validEvent } from "./roomEventWire";
import { settingsEvents } from "./roomSettingsEvents";
import { foldRoom, nextEvent, type RoomEvent, type RoomEventBody } from "./roomLog";

const peer = "playerabc123";
const code = "COURSE";
const day = { date: "2026-12-06", number: 1 };

function roomLog() {
  const events: RoomEvent[] = [];
  function say(body: RoomEventBody): void {
    const event = nextEvent(events, peer, body, 123);
    expect(validEvent(event)).toBe(true);
    events.push(event);
  }
  function state() {
    const room = foldRoom(code, events);
    if (!room) throw new Error("Room did not start");
    return room;
  }
  say({ kind: "hello", name: "Torin", spectator: false });
  return { say, state };
}

describe("lobby course picker", () => {
  it("keeps the same room, roster and settings when switching to a theme", () => {
    const initial = { ...createRoom(code, peer, "Torin"), turnSeconds: 30 as const };
    const next = chooseLobbyCourse(initial, "stadiums");
    expect(next).toMatchObject({
      code,
      players: initial.players,
      modeId: "stadiums",
      turnSeconds: 30,
      originId: initial.originId,
    });
    expect(next.dailyCourse).toBeUndefined();
  });

  it("plays the shared daily route even if the initiating player's start event used another seed", () => {
    const { say, state } = roomLog();
    const before = state();
    for (const event of settingsEvents(before, chooseLobbyCourse(before, "daily", day))) say(event);
    expect(state().dailyCourse).toEqual(day);
    say({ kind: "start", seed: 32 });
    const result = state();
    const expected = dailyCourse(day.date, day.number);
    expect(result.matchSeed).toBe(dailySeed(day));
    expect(result.targetIds).toEqual(expected?.targetIds);
    expect(result.roundOriginIds).toEqual(expected?.originIds);
    expect(
      playsDaily(
        day,
        result.targetIds.map((targetId, i) => ({
          targetId,
          originId: result.roundOriginIds?.[i] ?? "",
        })),
      ),
    ).toBe(true);
  });

  it("clears the daily when its rules no longer make the same course", () => {
    const { say, state } = roomLog();
    const before = state();
    for (const event of settingsEvents(before, chooseLobbyCourse(before, "daily", day))) say(event);
    const daily = state();
    const changed = configureRoom(daily, daily.modeId, daily.originId, 3, daily.blind);
    for (const event of settingsEvents(daily, changed)) say(event);
    expect(state().dailyCourse).toBeUndefined();
  });
});
