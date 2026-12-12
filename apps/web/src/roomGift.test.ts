/** New sent gifts must not invalidate historical sabotage packets or change a shot. */
import { describe, expect, it } from "vitest";
import { createRoom, type RoomState } from "./room";
import { foldRoom, nextEvent, type RoomEvent, type RoomEventBody } from "./roomLog";
import { decodeRoomMessage, encodeRoomMessage } from "./roomEventWire";
import {
  activeSabotage,
  applySabotage,
  availableSabotage,
  availableSabotageItems,
  sabotageKinds,
  giftKinds,
  originalSabotages,
  sabotagePool,
} from "./roomSabotage";

const host = "moxie000";
const recipient = "scout000";
const launch = { launcherId: "toothpick", azimuthDeg: 40, elevationDeg: 28, power: 0.16 };
function logFor(hostGifts: boolean, guestGifts: boolean): RoomEvent[] {
  const events: RoomEvent[] = [];
  function add(id: string, body: RoomEventBody): void {
    events.push(nextEvent(events, id, body, 1600 + events.length * 100));
  }
  add(host, {
    kind: "hello",
    spectator: false,
    name: "Moxie",
    sabotage: true,
    ...(hostGifts && { prankGifts: true }),
  });
  add(recipient, {
    kind: "hello",
    spectator: false,
    name: "Scout",
    sabotage: true,
    ...(guestGifts && { prankGifts: true }),
  });
  add(host, { kind: "start", seed: 31 });
  for (const playerId of [host, recipient]) {
    add(playerId, {
      kind: "shot",
      round: 0,
      scored: { playerId, score: 300, rawScore: 300, missMeters: 534, status: "ok", launch },
    });
  }
  return events;
}

function room(events: RoomEvent[]): RoomState {
  const state = foldRoom("GIFTLAB", events);
  if (!state) throw new Error("Could not fold gift room");
  return state;
}

describe("sent gifts", () => {
  it("lets a new room select any item once, without changing old assigned items", () => {
    const old = logFor(true, true);
    const before = room(old);
    expect(availableSabotageItems(before, host)).toEqual([availableSabotage(before, host)]);
    const newRoom = room(
      old.map((event) =>
        event.body.kind === "hello" ? { ...event, body: { ...event.body, gagOGram: true } } : event,
      ),
    );
    expect(availableSabotageItems(newRoom, host)).toEqual(sabotageKinds);
    const match = newRoom.matchId;
    if (!match) throw new Error("Missing match ID");
    const latest = applySabotage(newRoom, host, {
      match,
      round: 0,
      target: recipient,
      item: "teddy-gift",
    });
    expect(activeSabotage(latest, recipient, 1)?.item).toBe("teddy-gift");
    expect(availableSabotageItems(latest, host)).toEqual([]);
    expect(
      applySabotage(latest, host, { match, round: 0, target: recipient, item: "coffee-gift" }),
    ).toBe(latest);
  });

  it("freezes the pool when the match starts and leaves old rooms on their original draw", () => {
    const old = logFor(true, false);
    const first = room(old);
    expect(first.prankGifts).toBeUndefined();
    expect(sabotagePool(first)).toEqual(originalSabotages);
    old.push(
      nextEvent(
        old,
        recipient,
        { kind: "hello", spectator: false, name: "Scout", sabotage: true, prankGifts: true },
        2450,
      ),
    );
    expect(room(old).prankGifts).toBeUndefined();
    expect(availableSabotage(room(old), host)).toBe(availableSabotage(first, host));
    expect(room(logFor(true, true)).prankGifts).toBe(true);
    expect(sabotagePool(room(logFor(true, true)))).toHaveLength(5);
  });

  it("both gifts are drawable; the next turn gets the true sender without changing scores", () => {
    const state = room(logFor(true, true));
    for (const item of giftKinds) {
      const ids = Array.from({ length: 40 }, (_, i) => "test-match-" + i.toString());
      const selected = ids.find(
        (matchId) => availableSabotage({ ...state, matchId }, host) === item,
      );
      if (!selected) throw new Error("Unable to draw " + item);
      const active = { ...state, matchId: selected };
      const result = applySabotage(active, host, {
        match: selected,
        round: 0,
        target: recipient,
        item,
      });
      expect(result.results).toBe(active.results);
      expect(result.players).toBe(active.players);
      expect(activeSabotage(result, recipient, 1)).toMatchObject({
        sender: host,
        senderName: "Moxie",
        item,
      });
      expect(activeSabotage(result, recipient, 0)).toBeUndefined();
      expect(activeSabotage(result, host, 1)).toBeUndefined();
    }
  });

  it("accepts gifts only in their new backward-compatible ready envelope", () => {
    const base = logFor(true, true);
    const state = room(base);
    const gift = {
      match: state.matchId ?? "game",
      round: 0,
      target: recipient,
      item: "teddy-gift",
    } as const;
    function wire(body: RoomEventBody) {
      return decodeRoomMessage(
        encodeRoomMessage({ kind: "events", events: [nextEvent(base, host, body, 5000)] }),
      );
    }
    expect(wire({ kind: "ready", ready: false, prankGift: gift })).not.toBeNull();
    expect(wire({ kind: "ready", ready: false, sabotage: gift })).toBeNull();
    expect(wire({ kind: "ready", ready: true, prankGift: gift })).toBeNull();
    expect(
      wire({ kind: "ready", ready: false, sabotage: { ...gift, item: "beam-noodles" } }),
    ).not.toBeNull();
    expect(sabotagePool(createRoom("GIFTLAB", host, "Moxie"))).toEqual(originalSabotages);
  });
});
