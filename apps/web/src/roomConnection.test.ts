/** A solo room never opens MQTT or WebRTC, and a seeded start plays the same course every time. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RoomState } from "./room";
import type { PeerRoom } from "./peer";
import { RoomConnection } from "./roomConnection";
import { matchPlan } from "./roomCoursePlan";
import { roomGameSeed } from "./roomGameSeed";
import { roomWithDraft } from "./roomRuleQuery";

const connect = vi.hoisted(() =>
  vi.fn<typeof PeerRoom.connect>(() => new Promise<never>(() => undefined)),
);
vi.mock("./peer", async () => {
  const actual: Record<string, unknown> = await vi.importActual("./peer");
  return { ...actual, PeerRoom: { connect } };
});

const memory = new Map<string, string>();
const timers = new Set<number>();
beforeEach(() => {
  memory.clear();
  connect.mockClear();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
    },
  });
  vi.stubGlobal("window", {
    setInterval: (run: () => void, ms: number) => {
      const id = setInterval(run, ms) as unknown as number;
      timers.add(id);
      return id;
    },
    clearInterval: (id: number) => {
      clearInterval(id);
      timers.delete(id);
    },
  });
});
afterEach(() => {
  for (const id of timers) clearInterval(id);
  timers.clear();
  vi.unstubAllGlobals();
});

function open(code: string, solo: boolean): { room: RoomConnection; latest: () => RoomState } {
  let state: RoomState | undefined;
  const statuses: string[] = [];
  const room = new RoomConnection({
    code,
    id: "player000001",
    name: "Gopher",
    watchOnly: false,
    solo,
    onState: (next) => {
      state = next;
    },
    onStatus: (message) => statuses.push(message),
  });
  return {
    room,
    latest: () => {
      if (!state) throw new Error("The room never appeared");
      return state;
    },
  };
}

describe("solo rooms", () => {
  it("never connects to signalling, yet still makes a room this player hosts", () => {
    const { room, latest } = open("SOLOROOM", true);
    expect(connect).not.toHaveBeenCalled();
    expect(latest().players.map(({ id }) => id)).toEqual(["player000001"]);
    expect(latest().hostId).toBe("player000001");
    room.close();
  });

  it("does connect when the room is not solo", () => {
    const { room } = open("SHAREDROOM", false);
    expect(connect).toHaveBeenCalledTimes(1);
    room.close();
  });
});

it("does not create or join the room until local setup allows enrollment", () => {
  vi.useFakeTimers();
  const states: RoomState[] = [];
  let prepared = false;
  const room = new RoomConnection({
    code: "SETUPROOM",
    id: "player000001",
    name: "Gopher",
    watchOnly: false,
    solo: true,
    mayJoin: () => prepared,
    onState: (value) => states.push(value),
    onStatus: () => undefined,
  });
  try {
    vi.advanceTimersByTime(8_000);
    expect(states).toHaveLength(0);
    prepared = true;
    vi.advanceTimersByTime(650);
    expect(states.at(-1)?.players.map(({ id }) => id)).toEqual(["player000001"]);
  } finally {
    room.close();
    vi.useRealTimers();
  }
});

it("initializes the selected course before exposing the first lobby state", () => {
  const states: RoomState[] = [];
  const room = new RoomConnection({
    code: "CITY_SETUP",
    id: "player000001",
    name: "Gopher",
    watchOnly: false,
    solo: true,
    initialRoom: (state) => roomWithDraft(state, { origins: "cities", targets: "world" }),
    onState: (next) => states.push(next),
    onStatus: () => undefined,
  });
  try {
    expect(states).toHaveLength(1);
    expect(states[0]?.allowPlayerOrigins).toBe(false);
    expect(room.currentState()?.allowPlayerOrigins).toBe(false);
  } finally {
    room.close();
  }
});

describe("seeded starts", () => {
  function course(code: string, seed: number | undefined) {
    const { room, latest } = open(code, true);
    room.start(false, seed);
    const state = latest();
    room.close();
    return state;
  }

  it("plays the identical course for the same seed in separate rooms, and records the seed", () => {
    memory.clear();
    const first = course("COURSEONE", 0x1a2b3c4d);
    memory.clear();
    const second = course("COURSETWO", 0x1a2b3c4d);
    expect(first.phase).toBe("aim");
    expect(first.matchSeed).toBe(0x1a2b3c4d);
    expect(first.targetIds).toHaveLength(5);
    expect(second.targetIds).toEqual(first.targetIds);
    expect(second.roundOriginIds).toEqual(first.roundOriginIds);
  });

  it("writes an ordinary, reproducible varied seed when the player starts without a link seed", () => {
    const { room, latest } = open("VARIEDROOM", true);
    const lobby = latest();
    const sampled = roomGameSeed(lobby);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.25);
    try {
      room.start(false);
      const started = latest();
      expect(started.matchSeed).toBe(sampled);
      expect(started.targetIds).toEqual(matchPlan(lobby, sampled)?.targetIds);
      expect(started.roundOriginIds).toEqual(matchPlan(lobby, sampled)?.originIds);
    } finally {
      random.mockRestore();
      room.close();
    }
  });

  it("plays a different course for a different seed, and derives one from the lobby when none is given", () => {
    const base = course("COURSEONE", 1).targetIds;
    memory.clear();
    expect(course("COURSETWO", 2).targetIds).not.toEqual(base);
    memory.clear();
    expect(course("COURSETHREE", undefined).matchSeed).toBeTypeOf("number");
  });
});

it("reports discovery failure even when the local lobby already exists", () => {
  vi.useFakeTimers();
  const onStatus = vi.fn();
  let presence: Parameters<typeof PeerRoom.connect>[3] | undefined;
  connect.mockImplementationOnce((...args: Parameters<typeof PeerRoom.connect>) => {
    presence = args[3];
    return new Promise<never>(() => undefined);
  });
  const room = new RoomConnection({
    code: "DISCO",
    id: "player000001",
    name: "Gopher",
    watchOnly: false,
    onState: () => undefined,
    onStatus,
  });
  try {
    presence?.("online");
    presence?.("connecting", "GSplayer000002");
    vi.advanceTimersByTime(15_600);
    expect(onStatus).toHaveBeenLastCalledWith(expect.stringContaining("Found a player"), true);
    room.rename("Still here");
    expect(onStatus).toHaveBeenLastCalledWith(expect.stringContaining("Found a player"), true);
    presence?.("peer", "GSplayer000002");
    expect(onStatus).toHaveBeenLastCalledWith("");
  } finally {
    room.close();
    vi.useRealTimers();
  }
});
