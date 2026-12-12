/** Round-bound item use is agreed in the same room log as the real shots. */
import { describe, expect, it } from "vitest";
import { foldRoom, mergeEvents, nextEvent, type RoomEvent, type RoomEventBody } from "./roomLog";
import { activeSabotage, applySabotage, availableSabotage, sabotageTargets } from "./roomSabotage";
import { decodeRoomMessage, encodeRoomMessage } from "./roomEventWire";
import { resetRoom, type RoomState } from "./room";

const host = "moxie000",
  guest = "scout000",
  spare = "jerry000",
  watcher = "watcher0";

function match(legacy = false) {
  let log: RoomEvent[] = [];
  let at = 400_000;
  function append(peer: string, body: RoomEventBody) {
    log = mergeEvents(log, [nextEvent(log, peer, body, ++at)]);
  }
  function room(): RoomState {
    const state = foldRoom("PRANKLAB", log);
    if (!state) throw new Error("No room");
    return state;
  }
  for (const peer of [host, guest, spare, watcher]) {
    append(peer, {
      kind: "hello",
      name: peer,
      spectator: peer === watcher,
      ...(legacy && peer === guest ? {} : { sabotage: true }),
    });
  }
  append(host, { kind: "start", seed: 15 });
  for (const playerId of [host, guest, spare]) {
    append(playerId, {
      kind: "shot",
      round: 0,
      scored: {
        playerId,
        score: 500,
        rawScore: 500,
        missMeters: 45,
        status: "ok",
        launch: { launcherId: "toothpick", azimuthDeg: 30, elevationDeg: 25, power: 0.6 },
      },
    });
  }
  function send(peer: string, target: string) {
    const { matchId, round } = room();
    const item = availableSabotage(room(), peer);
    if (!matchId || !item) throw new Error("No item available");
    const command = { match: matchId, round, item, target };
    append(peer, { kind: "ready", ready: false, sabotage: command });
    return command;
  }
  return { room, append, send, history: () => log };
}

describe("round sabotage", () => {
  it("awards a shot item, queues the correct sender and delivers only in the next round", () => {
    const game = match();
    const original = game.room();
    const command = game.send(host, guest);
    const queued = game.room();
    expect(queued.sabotage?.[0]).toMatchObject({ ...command, sender: host, senderName: host });
    expect(activeSabotage(queued, guest)).toBeUndefined();
    expect(availableSabotage(queued, host)).toBeUndefined();
    expect(sabotageTargets(queued, spare).map((p) => p.id)).toEqual([host]);
    expect(activeSabotage(queued, guest, 1)?.item).toBe(command.item);
    expect(activeSabotage(queued, guest, 2)).toBeUndefined();
    expect(activeSabotage(queued, watcher, 1)).toBeUndefined();
    expect(queued.results).toEqual(original.results);
    expect(queued.players).toEqual(original.players);
    expect(queued.replayGate).toBe(original.replayGate);
    for (const peer of [host, guest, spare])
      game.append(peer, { kind: "review", round: 0, ready: true, skip: true });
    game.append(host, { kind: "advance", round: 0 });
    expect(game.room().phase).toBe("aim");
    expect(activeSabotage(game.room(), guest)?.sender).toBe(host);
    expect(resetRoom({ ...game.room(), phase: "complete" }).sabotage).toBeUndefined();
  });

  it("rejects self-target, spectators, wrong item, missed target race and final-round use", () => {
    const game = match();
    const state = game.room();
    const item = availableSabotage(state, host);
    if (!item || !state.matchId) throw new Error("No item available");
    const intent = { match: state.matchId, round: 0, item, target: guest };
    for (const patch of [
      { target: host },
      { target: watcher },
      { round: 2 },
      { match: "stale-game" },
    ]) {
      expect(applySabotage(state, host, { ...intent, ...patch })).toBe(state);
    }
    const rival = availableSabotage(state, spare);
    if (!rival) throw new Error("No rival item");
    const accepted = applySabotage(state, host, intent);
    expect(applySabotage(accepted, spare, { ...intent, item: rival })).toBe(accepted);
    expect(applySabotage(accepted, host, { ...intent, target: spare })).toBe(accepted);
    expect(availableSabotage({ ...state, round: state.rounds - 1 }, host)).toBeUndefined();
    expect(availableSabotage(match(true).room(), host)).toBeUndefined();
  });

  it("syncs through the existing ready wire envelope, without mutating the readiness gate", () => {
    const game = match();
    game.send(host, guest);
    const payload = { kind: "events", events: game.history() } as const;
    expect(decodeRoomMessage(encodeRoomMessage(payload))).toEqual(payload);
    expect(foldRoom("PRANKLAB", [...game.history()].reverse())?.sabotage).toEqual(
      game.room().sabotage,
    );
    const entry = game.history().at(-1);
    if (!entry || entry.body.kind !== "ready") throw new Error("No prank envelope");
    expect(
      decodeRoomMessage(
        encodeRoomMessage({
          kind: "events",
          events: [{ ...entry, body: { ...entry.body, ready: true } }],
        }),
      ),
    ).toBeNull();
  });
});
