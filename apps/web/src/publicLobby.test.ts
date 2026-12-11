/** Public lobby limits, auto-launch, handoff and match start rules. */
import { describe, expect, it } from "vitest";
import { createRoom, joinRoom, startRoom } from "./room";
import { canStartLobby, handOffLobby, parsePublicRoom, shouldAutoLaunch } from "./publicLobby";
import { launchGraceMs, lobbyAutomation, lobbyStartDeadline } from "./roomLobbyAutomation";
import { storeLaunch, takeLaunch } from "./matchLaunch";
import { readRoute } from "./roomRouting";
import { decodePeerMessage } from "./peerValidation";

function lobby(code: string, guests: number) {
  let state = createRoom(code, "host11111111", "Host");
  for (let i = 0; i < guests; i += 1)
    state = joinRoom(state, `guest${i.toString()}0000000`, "G", false);
  return state;
}
const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
};

describe("public room codes", () => {
  it("parses limits and rejects malformed or impossible ones", () => {
    expect(parsePublicRoom("PUBLIC-2-2")).toEqual({ min: 2, max: 2 });
    expect(parsePublicRoom("PUBLIC-1-5")).toEqual({ min: 1, max: 5 });
    expect(parsePublicRoom("PUBLIC-1-1")).toBeNull();
    expect(parsePublicRoom("PUBLIC-3-2")).toBeNull();
    expect(parsePublicRoom("PUBLIC-4-10")).toEqual({ min: 4, max: 10 });
    expect(parsePublicRoom("PUBLIC-2-32")).toEqual({ min: 2, max: 20 });
    expect(parsePublicRoom("PUBLIC-21-32")).toBeNull();
    expect(parsePublicRoom("PUBLIC-1-2")).toEqual({ min: 1, max: 2 });
    for (const bad of [
      "PUBLIC-0-2",
      "PUBLIC-5-4",
      "PUBLIC-2-99",
      "PUBLIC-02-4",
      "PUBLIC",
      "ABC-2-2",
    ])
      expect(parsePublicRoom(bad)).toBeNull();
  });
  it("routes /public to the directory and /public-2-2 to a room", () => {
    const make = () => "NEWCODE12";
    expect(readRoute(new URL("https://x/public"), "/", make)).toEqual({ screen: "public" });
    expect(readRoute(new URL("https://x/public-2-2"), "/", make)).toEqual({
      screen: "room",
      code: "PUBLIC-2-2",
      fresh: false,
    });
  });
});

describe("public lobby", () => {
  it("enables start only at the minimum and caps at the maximum", () => {
    let state = lobby("PUBLIC-2-3", 0);
    expect(canStartLobby(state)).toBe(false);
    state = joinRoom(state, "guest10000000", "A", false);
    expect(canStartLobby(state)).toBe(true);
    expect(shouldAutoLaunch(state)).toBe(false);
    state = joinRoom(state, "guest20000000", "B", false);
    expect(shouldAutoLaunch(state)).toBe(true);
    expect(joinRoom(state, "guest30000000", "C", false)).toBe(state);
  });
  it("refuses spectators and never starts a game in the lobby itself", () => {
    const state = lobby("PUBLIC-2-4", 1);
    expect(joinRoom(state, "watcher000000", "W", true)).toBe(state);
    expect(startRoom(state, 0)).toBe(state);
  });
  it("hands a full lobby to a new room exactly once", () => {
    const full = lobby("PUBLIC-2-2", 1);
    const moved = lobbyAutomation(full, undefined, 0, () => "MATCH2345", 1);
    expect(moved.handoff).toEqual({
      code: "MATCH2345",
      players: ["host11111111", "guest00000000"],
    });
    expect(lobbyAutomation(moved, undefined, 0, () => "OTHER2345", 1)).toBe(moved);
    expect(joinRoom(moved, "late00000000", "L", false)).toBe(moved);
    expect(handOffLobby(lobby("PUBLIC-2-4", 0), "MATCH2345").handoff).toBeUndefined();
  });
  it("lets the host start early at the minimum", () => {
    const state = lobby("PUBLIC-2-4", 1);
    expect(handOffLobby(state, "MATCH2345").handoff?.players).toHaveLength(2);
  });
});

describe("handed-off match room", () => {
  const launch = { code: "MATCH2345", host: true, expected: 3, min: 2 };
  it("starts when everyone arrived, or after the grace period at the minimum", () => {
    const two = lobby("MATCH2345", 1);
    expect(lobbyAutomation(two, launch, 1000, () => "X", 0)).toBe(two);
    expect(lobbyAutomation(two, launch, 16000, () => "X", 0).phase).toBe("aim");
    expect(lobbyAutomation(lobby("MATCH2345", 2), launch, 1000, () => "X", 0).phase).toBe("aim");
    expect(lobbyAutomation(lobby("MATCH2345", 0), launch, 99999, () => "X", 0).phase).toBe("lobby");
  });
  it("shows only a real grace-period deadline, not a roster-only start", () => {
    const two = lobby("MATCH2345", 1);
    const connectedAt = 7000;
    expect(lobbyStartDeadline(two, launch, connectedAt)).toBe(connectedAt + launchGraceMs);
    expect(lobbyAutomation(two, launch, launchGraceMs - 1, () => "X", 0)).toBe(two);
    expect(lobbyAutomation(two, launch, launchGraceMs, () => "X", 0).phase).toBe("aim");
    expect(lobbyStartDeadline(two, undefined, connectedAt)).toBeUndefined();
    expect(lobbyStartDeadline(lobby("MATCH2345", 2), launch, connectedAt)).toBeUndefined();
    expect(lobbyStartDeadline(lobby("MATCH2345", 0), launch, connectedAt)).toBeUndefined();
    expect(lobbyStartDeadline(lobby("PUBLIC-2-4", 1), launch, connectedAt)).toBeUndefined();
  });
  it("stores a launch once, for the right room, and expires it", () => {
    const store = memory();
    storeLaunch(store, launch, 1000);
    expect(takeLaunch(store, "OTHER", 2000)).toBeNull();
    storeLaunch(store, launch, 1000);
    expect(takeLaunch(store, "MATCH2345", 2000)).toEqual(launch);
    expect(takeLaunch(store, "MATCH2345", 2000)).toBeNull();
    storeLaunch(store, launch, 1000);
    expect(takeLaunch(store, "MATCH2345", 100000)).toBeNull();
  });
});

describe("handoff wire format", () => {
  it("accepts a valid handoff and rejects one pointing at a public room", () => {
    const state = handOffLobby(lobby("PUBLIC-2-2", 1), "MATCH2345");
    const send = (value: unknown) =>
      decodePeerMessage("GS1:" + JSON.stringify({ kind: "state", value }));
    expect(send(state)).not.toBeNull();
    expect(send({ ...state, handoff: { code: "PUBLIC-2-2", players: [] } })).toBeNull();
  });
});
