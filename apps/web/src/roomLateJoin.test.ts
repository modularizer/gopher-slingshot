/** Exercise late entry and immediate round advance through independent room connections. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RoomConnection } from "./roomConnection";
import type { DiscoverySignal, RoomMessage } from "./peer";
import type { RoomState, RoundScore } from "./room";
import type { RoomEvent } from "./roomLog";

type Endpoint = {
  receive: (message: RoomMessage, sender: string) => void;
  presence: (kind: DiscoverySignal, sender?: string) => void;
  sent: RoomMessage[];
};
const endpoints = vi.hoisted(() => new Map<string, Endpoint>());

vi.mock("./peer", async () => {
  const actual: Record<string, unknown> = await vi.importActual("./peer");
  return {
    ...actual,
    PeerRoom: {
      connect: (
        _code: string,
        id: string,
        receive: Endpoint["receive"],
        presence: Endpoint["presence"],
      ) => {
        const sent: RoomMessage[] = [];
        endpoints.set(id, { receive, presence, sent });
        return Promise.resolve({
          send: (message: RoomMessage) => sent.push(message),
          close: () => endpoints.delete(id),
        });
      },
    },
  };
});

const host = "ffffffffffff";
const friend = "eeeeeeeeeeee";
const late = "aaaaaaaaaaaa";
const code = "LATEJOIN";
const connections: RoomConnection[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_800_000_000_000);
  vi.stubGlobal("window", { setInterval, clearInterval });
  const storage = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  });
});

afterEach(() => {
  connections.splice(0).forEach((connection) => {
    connection.close();
  });
  endpoints.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function open(id: string, joinExisting = false, watchOnly = false) {
  const displayed: RoomState[] = [];
  const connection = new RoomConnection({
    code,
    id,
    name: id,
    joinExisting,
    watchOnly,
    onState: (state) => displayed.push(state),
    onStatus: () => undefined,
  });
  connections.push(connection);
  await Promise.resolve();
  const endpoint = endpoints.get(id);
  if (!endpoint) throw new Error("No transport opened");
  endpoint.presence("online");
  return { connection, endpoint, displayed };
}

/** Transfer real room message envelopes over the independently maintained connections. */
function flush() {
  for (let pass = 0; pass < 20; pass++) {
    const sent = [...endpoints].flatMap(([sender, endpoint]) =>
      endpoint.sent.splice(0).map((message) => ({ sender, message })),
    );
    if (!sent.length) return;
    for (const { sender, message } of sent) {
      for (const [peer, endpoint] of endpoints)
        if (peer !== sender) endpoint.receive(message, "GS" + sender);
    }
  }
  throw new Error("Room traffic failed to settle");
}

function score(playerId: string, points: number): RoundScore {
  return {
    playerId,
    score: points,
    rawScore: points,
    missMeters: 10,
    status: "ok",
    launch: { launcherId: "planet", azimuthDeg: 0, elevationDeg: -30, power: 1 },
  };
}

function state(connection: RoomConnection): RoomState {
  const current = connection.currentState();
  if (!current) throw new Error("Missing room state");
  return current;
}

function shoot(connection: RoomConnection, playerId: string, points: number) {
  const current = state(connection);
  expect(connection.submitLocalShot(score(playerId, points), current)).toBeDefined();
  flush();
}

function sync() {
  vi.advanceTimersByTime(6_500);
  flush();
  vi.advanceTimersByTime(650);
  flush();
}

describe("late room entry", () => {
  it("never emits a rival room hello and waits for complete history in multiple chunks", async () => {
    const a = await open(host);
    const b = await open(friend, true);
    sync();
    sync();
    expect(state(a.connection).players).toHaveLength(2);
    a.connection.start(false, 73);
    flush();
    vi.advanceTimersByTime(2_000);
    shoot(a.connection, host, 75);
    // Grow history beyond one envelope so an entrant can see a lobby before the start arrives.
    for (let i = 0; i < 42; i++) a.connection.rename("Host " + String(i));
    flush();
    const prior = state(a.connection);
    expect(prior.phase).toBe("aim");
    expect(prior.results).toHaveLength(1);

    const c = await open(late, true);
    vi.advanceTimersByTime(6_500);
    expect(c.displayed).toHaveLength(0);
    expect(c.endpoint.sent.every((m) => m.kind !== "events")).toBe(true);

    // Deliver the host's current digest, then only its first history batch.
    a.endpoint.receive({ kind: "digest", have: {} }, "GS" + late);
    const hostMessages = a.endpoint.sent.splice(0);
    const batches = hostMessages.filter(
      (m): m is { kind: "events"; events: RoomEvent[] } => m.kind === "events",
    );
    expect(batches.length).toBeGreaterThan(1);
    for (const message of hostMessages.filter((m) => m.kind === "digest"))
      c.endpoint.receive(message, "GS" + host);
    const firstBatch = batches[0];
    if (!firstBatch) throw new Error("Missing first batch");
    c.endpoint.receive(firstBatch, "GS" + host);
    vi.advanceTimersByTime(650);
    expect(c.displayed).toHaveLength(0);
    expect(c.endpoint.sent.every((m) => m.kind !== "events")).toBe(true);
    for (const message of batches.slice(1)) c.endpoint.receive(message, "GS" + host);
    sync();

    const joined = state(c.connection);
    expect(joined.hostId).toBe(host);
    expect(joined.matchId).toBe(prior.matchId);
    expect(joined.targetIds).toEqual(prior.targetIds);
    expect(joined.round).toBe(prior.round);
    expect(joined.results).toEqual(prior.results);
    expect(joined.players.find((p) => p.id === late)).toMatchObject({
      watchOnly: false,
      spectator: true,
      total: 0,
    });
    expect(state(a.connection)).toEqual(joined);
    expect(state(b.connection)).toEqual(joined);

    shoot(b.connection, friend, 65);
    expect(state(a.connection).phase).toBe("reveal");
    c.connection.nextRound(0); // Queued newcomer must not skip other players' review.
    flush();
    expect(state(a.connection).phase).toBe("reveal");
    a.connection.nextRound(0);
    b.connection.nextRound(0); // A duplicate click raced with the first.
    flush();
    for (const connection of [a.connection, b.connection, c.connection]) {
      const next = state(connection);
      expect(next).toMatchObject({ phase: "aim", round: 1, results: [] });
      expect(next.players.find((p) => p.id === late)).toMatchObject({
        spectator: false,
        watchOnly: false,
        total: 0,
      });
      expect(next.players.find((p) => p.id === host)?.total).toBe(75);
      expect(next.players.find((p) => p.id === friend)?.total).toBe(65);
    }
    vi.advanceTimersByTime(2_000);
    shoot(c.connection, late, 42);
    expect(state(a.connection).results[0]).toMatchObject({ playerId: late, score: 42 });
    expect(state(b.connection).players.find((p) => p.id === late)?.total).toBe(42);
    expect(state(c.connection)).toEqual(state(a.connection));
  });
});
