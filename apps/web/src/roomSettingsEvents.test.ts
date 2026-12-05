/** Lobby settings turn into exactly the events that change the log's room to match. */
import { describe, expect, it } from "vitest";
import { configureRoom, configureRoomTurnLimit, createRoom } from "./room";
import { settingsEvents } from "./roomSettingsEvents";

const base = createRoom("ABCD", "playerone1", "One");

describe("settings events", () => {
  it("emits nothing when nothing changed", () => {
    expect(settingsEvents(base, base)).toEqual([]);
  });
  it("emits one config event for any rules change", () => {
    const next = configureRoom(base, base.modeId, base.originId, 10, base.blind);
    const events = settingsEvents(base, next);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: "config", rounds: 10 });
  });
  it("emits a turn-limit event on its own", () => {
    const next = configureRoomTurnLimit(base, 30);
    const kinds = settingsEvents(base, next).map((event) => event.kind);
    expect(kinds).toEqual(["turn-limit"]);
  });
});
