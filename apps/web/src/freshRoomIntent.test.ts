/** Creating and refreshing a new room is different from following someone else's invite. */
import { describe, expect, it } from "vitest";
import { preserveFreshRoomIntent } from "./freshRoomIntent";
import { tabStorageWithFallback } from "./tabStorage";
import type { AppRoute } from "./roomRouting";

describe("new room intent", () => {
  const explicit: AppRoute = { screen: "room", code: "NEWROOM", fresh: false };
  it("marks only the creating tab and survives a pre-admission reload", () => {
    const tab = tabStorageWithFallback(() => {
      throw new Error("storage disabled");
    });
    const other = tabStorageWithFallback(() => {
      throw new Error("storage disabled");
    });
    expect(preserveFreshRoomIntent(explicit, true, 1000, tab)).toMatchObject({ fresh: true });
    expect(preserveFreshRoomIntent(explicit, false, 2000, tab)).toMatchObject({ fresh: true });
    expect(preserveFreshRoomIntent(explicit, false, 2000, other)).toMatchObject({ fresh: false });
    expect(preserveFreshRoomIntent({ ...explicit, code: "OTHER" }, false, 2000, tab)).toMatchObject(
      { fresh: false },
    );
    expect(preserveFreshRoomIntent(explicit, false, 700_000, tab)).toMatchObject({ fresh: false });
  });
});
