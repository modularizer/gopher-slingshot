/** A reloaded tab gets its room history back, and corrupt saves are ignored. */
import { beforeEach, describe, expect, it } from "vitest";
import { nextEvent } from "./roomLog";
import { loadRoomLog, saveRoomLog } from "./roomLogStore";

const memory = new Map<string, string>();
beforeEach(() => {
  memory.clear();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
    },
  });
});

describe("room log store", () => {
  it("round-trips a log for the same room and player", () => {
    const event = nextEvent([], "playerone1", { kind: "hello", name: "One", spectator: false }, 5);
    saveRoomLog("ABCD", "playerone1", [event]);
    expect(loadRoomLog("ABCD", "playerone1")).toEqual([event]);
    expect(loadRoomLog("WXYZ", "playerone1")).toEqual([]);
  });
  it("ignores corrupt or invalid saves", () => {
    memory.set("gopher-room-log-v1:ABCD:playerone1", "not json");
    expect(loadRoomLog("ABCD", "playerone1")).toEqual([]);
    memory.set("gopher-room-log-v1:ABCD:playerone1", JSON.stringify([{ nope: true }]));
    expect(loadRoomLog("ABCD", "playerone1")).toEqual([]);
  });
});
