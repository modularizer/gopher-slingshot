/** Identity colors survive reveal ordering, standings and changes to who's actively playing. */
import { describe, expect, it } from "vitest";
import { globeShotColor } from "./matchGlobeScene";
import { placeById } from "./locations";
import { decodePeerMessage } from "./peerValidation";
import { roomPodium } from "./podiumResults";
import { buildRoundGlobeShot, roundGlobeInputs } from "./roundGlobe";
import { advanceRoom, createRoom, joinRoom, resetRoom, startRoom, type RoomState } from "./room";
import { roomPlayerColors } from "./roomMatchColors";
import { setRoomObserver } from "./roomObserver";

const host = "host000001";
const guest = "guest00002";
const scout = "scout00003";
const lobby = joinRoom(
  joinRoom(createRoom("TEST", host, "Milo"), guest, "Hazel", false),
  scout,
  "Scout",
  true,
);
const initial = startRoom(lobby, 0);
const launch = { launcherId: "planet", azimuthDeg: 50, elevationDeg: -20, power: 1 };

function results(state: RoomState, order: string[]): RoomState {
  return {
    ...state,
    phase: "reveal",
    results: order.map((playerId, i) => ({
      playerId,
      score: (i + 1) * 100,
      rawScore: (i + 1) * 100,
      status: "landed",
      missMeters: 482,
      launch,
    })),
    players: state.players.map((player) => ({
      ...player,
      total: (order.indexOf(player.id) + 1) * 100,
    })),
  };
}

function shots(state: RoomState) {
  const target = placeById(state.targetIds[state.round] ?? "");
  if (!target) throw new Error("Expected a round target");
  return roundGlobeInputs(state, target).map(buildRoundGlobeShot);
}

describe("match player colors", () => {
  it("uses the same player colors for both globe paths and labels after ranking and reveal both flip", () => {
    const first = results(initial, [host, guest]);
    const second = results(advanceRoom(first, 1000), [guest, host]);
    second.players.reverse();
    expect(roomPodium(first).after.map(({ id }) => id)).toEqual([guest, host]);
    expect(roomPodium(second).after.map(({ id }) => id)).toEqual([host, guest]);
    const firstShots = shots(first);
    const secondShots = shots(second);
    expect(firstShots.map(({ playerId }) => playerId)).toEqual([host, guest]);
    expect(secondShots.map(({ playerId }) => playerId)).toEqual([guest, host]);
    const firstColors = new Map(firstShots.map((shot) => [shot.playerId, globeShotColor(shot)]));
    expect(new Set(firstColors.values()).size).toBe(2);
    for (const shot of secondShots) {
      expect(shot.color).toBe(firstColors.get(shot.playerId));
      expect(globeShotColor(shot)).toBe(shot.color);
    }
    for (const player of roomPodium(second).after)
      expect(player.color).toBe(firstColors.get(player.id));
    expect(globeShotColor({ round: 1 })).not.toBe(globeShotColor({ round: 2 }));
  });

  it("keeps colors reserved through observing and appends an entering observer after the original players", () => {
    const colors = roomPlayerColors(initial);
    expect(colors.size).toBe(2);
    expect(colors.get(scout)).toBeUndefined();
    const toggled = setRoomObserver(setRoomObserver(initial, guest, true), scout, false);
    const first = results(toggled, [host, guest]);
    const next = advanceRoom(first, 1000);
    const nextColors = roomPlayerColors(next);
    expect(nextColors.get(host)).toBe(colors.get(host));
    expect(nextColors.get(guest)).toBe(colors.get(guest));
    expect(nextColors.get(scout)).toBeDefined();
    expect(new Set(nextColors.values()).size).toBe(3);
    expect(shots(first).find(({ playerId }) => playerId === guest)?.color).toBe(colors.get(guest));
    expect(next.players.find(({ id }) => id === guest)?.spectator).toBe(true);
    expect(resetRoom({ ...next, phase: "complete" }).matchColorOrder).toBeUndefined();
  });

  it("replicates valid assignments and rejects malformed or duplicate color slots", () => {
    const decode = (state: unknown) =>
      decodePeerMessage("GS1:" + JSON.stringify({ kind: "state", value: state }));
    expect(decode(initial)).toMatchObject({
      kind: "state",
      value: { matchColorOrder: [guest, host] },
    });
    expect(decode({ ...initial, matchColorOrder: [host, host] })).toBeNull();
    expect(decode({ ...initial, matchColorOrder: [17] })).toBeNull();
    expect(decode(lobby)).toMatchObject({ kind: "state" });
  });
});
