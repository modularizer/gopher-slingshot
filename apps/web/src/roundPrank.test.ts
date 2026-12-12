/** Solo randomness and actual sender attribution use the same read-only selection. */
import { describe, expect, it } from "vitest";
import { createRoom, type RoomState } from "./room";
import { roundPrank } from "./roundPrank";
import { sabotageKinds } from "./roomSabotage";

function roomForView(seed: number, rounds = 1) {
  const host = "jerry000";
  const initial = createRoom("SOLOPRANK", host, "Jerry");
  const player = initial.players[0];
  if (!player) throw new Error("Host not created");
  const state: RoomState = {
    ...initial,
    phase: "aim",
    matchId: "solo:1764000000000:1",
    matchSeed: seed,
    rounds,
    prankGifts: true,
  };
  return { state, host, guest: { ...player, id: "moxie000", name: "Moxie" } };
}

describe("round pranks", () => {
  it("covers all three gags plus ordinary one-round solo games, with no invented sender", () => {
    const choices = new Set<string>();
    let regular = 0;
    for (let seed = 0; seed < 240; seed++) {
      const { state, host } = roomForView(seed);
      const selected = roundPrank(state, host, 0, true);
      if (!selected) {
        regular++;
        continue;
      }
      expect(selected.source).toBe("solo");
      expect(selected).not.toHaveProperty("delivery");
      choices.add(selected.item);
    }
    expect(choices).toEqual(new Set(sabotageKinds));
    expect(regular).toBeGreaterThan(130);
    expect(regular).toBeLessThan(220);
  });

  it("selects at most one round per match and is unchanged from aim to replay and standings", () => {
    for (let seed = 0; seed < 100; seed++) {
      const { state, host } = roomForView(seed, 5);
      const before = Array.from({ length: state.rounds }, (_, round) =>
        roundPrank({ ...state, round }, host, round, true),
      );
      const after = Array.from({ length: state.rounds }, (_, round) =>
        roundPrank({ ...state, round, phase: "reveal", revision: 99 }, host, round, true),
      );
      expect(after).toEqual(before);
      expect(before.filter(Boolean).length).toBeLessThanOrEqual(1);
    }
  });

  it("does not add random pranks to connected rooms or other players", () => {
    for (let seed = 0; seed < 36; seed++) {
      const { state, host, guest } = roomForView(seed);
      expect(roundPrank(state, host, 0, false)).toBeUndefined();
      expect(roundPrank(state, guest.id, 0, true)).toBeUndefined();
      const coPlaying = { ...state, players: [...state.players, guest] };
      expect(roundPrank(coPlaying, host, 0, true)).toBeUndefined();
    }
  });

  it("gives every player the same daily gag and round regardless of their private match ID", () => {
    const daily = { date: "2026-12-11", number: 1 };
    const { state, host, guest } = roomForView(33, 5);
    const choices = new Set<string>();
    for (let seed = 0; seed < 120; seed++) {
      const marked = { ...state, matchSeed: seed, dailyCourse: daily };
      const fromAddress = {
        ...state,
        matchId: "another-browser",
        matchSeed: seed,
        players: [guest],
      };
      for (let round = 0; round < state.rounds; round++) {
        const a = roundPrank(marked, host, round, true);
        const b = roundPrank(fromAddress, guest.id, round, true, daily);
        expect(a).toEqual(b);
        if (a) choices.add(a.item);
      }
    }
    expect(choices).toEqual(new Set(sabotageKinds));
  });

  it("prioritizes the real sender and preserves their original credit at the correct round", () => {
    const { state, host, guest } = roomForView(17, 4);
    const delivery = {
      match: state.matchId ?? "game",
      round: 0,
      target: host,
      item: "wet-cement" as const,
      sender: guest.id,
      senderName: guest.name,
      senderCostume: "pilot",
    };
    const received = { ...state, players: [...state.players, guest], sabotage: [delivery] };
    expect(roundPrank(received, host, 0, false)).toBeUndefined();
    expect(roundPrank(received, guest.id, 1, false)).toBeUndefined();
    expect(roundPrank(received, host, 1, false)).toMatchObject({ source: "sent", delivery });
    expect(roundPrank(received, host, 1, true)).toEqual(roundPrank(received, host, 1, false));
  });
});
