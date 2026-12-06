/** Private room links and small country cohorts must stay out of public activity. */
import { describe, expect, it } from "vitest";
import {
  ActivityPeers,
  activeMatchPulse,
  activityLifetime,
  activityPulse,
  publicDirectoryPath,
  readActivityPulse,
} from "./publicActivityWire";

const id = "f".repeat(24);
const publicPath = "cities/world/5/easy/PUBLIC-2-4";
const privatePath = "cities/world/5/easy/X7QT";

describe("public activity protocol", () => {
  it("advertises only canonical named public routes and never private or custom paths", () => {
    expect(publicDirectoryPath(publicPath)).toBe(publicPath);
    const named = "cities/world/5/easy/MY-PUBLIC-ROOM";
    expect(publicDirectoryPath(named)).toBe(named);
    expect(activityPulse(id, "l", named)).toBe("vl" + id + "/" + named);
    for (const path of [
      privatePath,
      "cities/world/5/easy/PUBLIC-ROOM?token=private",
      "cities/world/5/easy/PUBLIC-2-4-AADDEEFF",
      "cities/world/5/easy/PUBLIC-2-4?origin=geo:gps",
      "custom-origin-token/world/5/easy/PUBLIC-2-4",
      "cities/custom-target-token/5/easy/PUBLIC-2-4",
      "https://other.example/" + publicPath,
    ]) {
      expect(publicDirectoryPath(path)).toBeUndefined();
      expect(activityPulse(id, "l", path)).toBe("vl" + id);
      expect(readActivityPulse("vl" + id + "/" + path)).toBeUndefined();
    }
    expect(activityPulse(id, "g", publicPath)).toBe("vg" + id);
  });

  it("deduplicates activity and removes a public waiting count when the player starts a game", () => {
    const peers = new ActivityPeers();
    peers.receive(activityPulse(id, "l", publicPath), 0);
    peers.receive(activityPulse(id, "l", publicPath), 1);
    expect(peers.summary(1)).toMatchObject({ lobbies: 1, rooms: [{ path: publicPath, count: 1 }] });
    peers.receive(activityPulse(id, "g"), 2);
    expect(peers.summary(2)).toMatchObject({ games: 1, lobbies: 0, rooms: [] });
    expect(peers.summary(activityLifetime + 2)).toMatchObject({ games: 0, rooms: [] });
  });

  it("deduplicates solo and group heartbeats without any room data", () => {
    const peers = new ActivityPeers();
    const second = "9".repeat(24);
    const solo = activeMatchPulse(id, "solo");
    expect(solo).toBe("ms" + id);
    peers.receive(solo, 0);
    peers.receive(solo, 1);
    peers.receive(activeMatchPulse(second, "group"), 1);
    peers.receive(activeMatchPulse("7".repeat(24), "group") + "/" + privatePath, 1);
    expect(peers.summary(1)).toMatchObject({ soloMatches: 1, groupMatches: 1, rooms: [] });
    peers.receive(activeMatchPulse(id, undefined), 2);
    expect(peers.summary(2)).toMatchObject({ soloMatches: 0, groupMatches: 1 });
    expect(peers.summary(activityLifetime + 1)).toMatchObject({ soloMatches: 0, groupMatches: 0 });
  });

  it("hides small country cohorts, expires entries, and accepts withdrawal", () => {
    const peers = new ActivityPeers();
    const fifth = "e".repeat(24);
    const four = ["a", "b", "c", "d"].map((part) => part.repeat(24));
    for (const first of four) peers.receive("c" + first + "US", 0);
    expect(peers.summary(0).countries).toEqual([]);
    peers.receive("c" + fifth + "US", 1);
    expect(peers.summary(1).countries).toEqual([{ country: "US", count: 5 }]);
    peers.receive("c" + fifth + "--", 2);
    expect(peers.summary(2).countries).toEqual([]);
    expect(readActivityPulse("c" + id + "XY")).toBeUndefined();
  });
});
