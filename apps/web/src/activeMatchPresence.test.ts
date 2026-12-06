/** Only ongoing matches from the host can contribute to the live game estimate. */
import { describe, expect, it } from "vitest";
import { createRoom } from "./room";
import { activeMatchPresence } from "./activeMatchPresence";

describe("active match presence", () => {
  it("counts the host once, distinguishing players from observers", () => {
    const lobby = createRoom("PRIVATE", "host", "Jerry");
    expect(activeMatchPresence(lobby, "host")).toBeUndefined();
    const active = { ...lobby, phase: "aim" as const };
    expect(activeMatchPresence(active, "host")).toBe("solo");
    const player = active.players[0];
    if (!player) throw new Error("Missing host");
    active.players = [player, { ...player, id: "guest", spectator: true }];
    expect(activeMatchPresence(active, "host")).toBe("solo");
    active.players = [player, { ...player, id: "guest", spectator: false }];
    expect(activeMatchPresence(active, "guest")).toBeUndefined();
    expect(activeMatchPresence(active, "host")).toBe("group");
    expect(activeMatchPresence({ ...active, phase: "complete" }, "host")).toBeUndefined();
  });
});
