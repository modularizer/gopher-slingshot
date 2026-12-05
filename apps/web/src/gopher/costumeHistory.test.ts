/** Names and costume preferences remain local to this browser, with separate room locks. */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  costumeHistory,
  recordPlayedCostume,
  savedRoomPick,
  storeRoomPick,
} from "./costumeHistory";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubStorage(): void {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  });
}

describe("costume preference storage", () => {
  it("prioritizes the last costume played before the legacy selected costume", () => {
    stubStorage();
    localStorage.setItem("gopher-costume", "classic");
    recordPlayedCostume("pilot");
    recordPlayedCostume("cowboy");
    recordPlayedCostume("pilot");
    expect(costumeHistory()).toEqual(["pilot", "cowboy", "classic"]);
  });

  it("isolates confirmed room picks and clears them on departure", () => {
    stubStorage();
    storeRoomPick("ABCDE", "guest1", "pilot");
    expect(savedRoomPick("ABCDE", "guest1")).toBe("pilot");
    expect(savedRoomPick("ABCDE", "guest2")).toBeUndefined();
    expect(savedRoomPick("OTHER", "guest1")).toBeUndefined();
    storeRoomPick("ABCDE", "guest1");
    expect(savedRoomPick("ABCDE", "guest1")).toBeUndefined();
  });
});
