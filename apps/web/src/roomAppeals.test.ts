/** Authority, pending case timing, and a room moving on without waiting on the judge. */
import { describe, expect, it } from "vitest";
import { archivedCourtScore, courtWaitMs, applyRoomAppeal } from "./roomAppeals";
import { canSkipPodium, setRoomReviewReady } from "./roomReview";
import { advanceRoom, createRoom, type RoomState } from "./room";
import { decodeRoomMessage, encodeRoomMessage } from "./roomEventWire";
const id = "appealplayer";
const other = "otherplayer";
const match = "ROOM467:1777000000000:0";
const first = "appealticket1";
const second = "appealticket2";
const launch = { launcherId: "planet", azimuthDeg: 12, elevationDeg: 50, power: 0.7 };
function room(): RoomState {
  const initial = createRoom("ROOM467", id, "Torin");
  const players = initial.players.map((p) => ({
    ...p,
    supportsScoreAppeals: true,
    total: 79,
    submitted: true,
  }));
  return {
    ...initial,
    players,
    matchId: match,
    rounds: 2,
    targetIds: ["tokyo", "sydney"],
    phase: "reveal",
    revealAdvanceAt: 21_000,
    replayGate: { ready: [id], bypassAt: 60_000, skip: [] },
    results: [
      { playerId: id, score: 79, rawScore: 72, status: "landed", missMeters: 1200, launch },
    ],
  };
}
const send = (
  state: RoomState,
  action: "file" | "verdict" | "withdraw",
  ticket: string,
  at: number,
) => applyRoomAppeal(state, id, 0, at, { action, ticket, match });

describe("gopher small claims court", () => {
  it("pays each intentional slow appeal, not each retry, while preserving accuracy", () => {
    const start = room();
    const file = send(start, "file", first, 500);
    expect(send(file, "file", second, 800)).toBe(file);
    expect(send(file, "verdict", first, 500 + courtWaitMs - 1)).toBe(file);
    const result = send(file, "verdict", first, 500 + courtWaitMs);
    expect(result.players[0]?.total).toBe(80);
    expect(result.results[0]).toMatchObject({
      score: 80,
      rawScore: 72,
      missMeters: 1200,
      appealBonus: 1,
    });
    expect(send(result, "verdict", first, 520 + courtWaitMs)).toBe(result);
    const refiled = send(result, "file", second, 1050 + courtWaitMs);
    const repeated = send(refiled, "verdict", second, 1050 + courtWaitMs * 2);
    expect(repeated.results[0]?.score).toBe(81);
    expect(repeated.scoreAppealCount).toBe(2);
  });
  it("leaves readiness untouched and applies the late verdict to the original shot", () => {
    const start = room();
    const pending = send(start, "file", first, 20_500);
    expect(pending.replayGate).toBe(start.replayGate);
    expect(pending.revealAdvanceAt).toBe(start.revealAdvanceAt);
    const playing = advanceRoom(pending, 21_001);
    const paid = send(playing, "verdict", first, 20_500 + courtWaitMs);
    expect(paid.phase).toBe("aim");
    expect(paid.round).toBe(1);
    expect(paid.results).toEqual([]);
    expect(paid.players[0]?.total).toBe(80);
    expect(archivedCourtScore(79, 0, paid, id, 1)).toBe(80);
    expect(archivedCourtScore(80, 1, paid, id, 1)).toBe(80);
    expect(archivedCourtScore(79, 0, paid, id, 2)).toBe(79);
  });
  it("lets the other player skip the podium while an appeal is unfinished", () => {
    const initial = room();
    const firstPlayer = initial.players[0];
    if (!firstPlayer) throw new Error("Fixture needs a player");
    const two = {
      ...initial,
      players: [...initial.players, { ...firstPlayer, id: other }],
      results: [
        ...initial.results,
        { playerId: other, score: 30, rawScore: 30, status: "landed", missMeters: 2000, launch },
      ],
    };
    const filed = send(two, "file", first, 20_000);
    const appellantVote = setRoomReviewReady(filed, 0, true, 20_010, id, true);
    expect(canSkipPodium(appellantVote)).toBe(false);
    const bothReady = setRoomReviewReady(appellantVote, 0, true, 20_020, other, true);
    expect(canSkipPodium(bothReady)).toBe(true);
    const movedOn = advanceRoom(bothReady, 20_021);
    expect(send(movedOn, "verdict", first, 36_000).players[0]?.total).toBe(80);
  });

  it("rejects a wrong sender, another game's case, unsupported peers, or a withdrawn case", () => {
    const state = room();
    expect(applyRoomAppeal(state, other, 0, 1000, { match, ticket: first, action: "file" })).toBe(
      state,
    );
    expect(
      applyRoomAppeal(state, id, 0, 1000, { match: "OtherGame", ticket: first, action: "file" }),
    ).toBe(state);
    const mixed = {
      ...state,
      players: state.players.map((p) => ({ ...p, supportsScoreAppeals: false })),
    };
    expect(send(mixed, "file", first, 1000)).toBe(mixed);
    const withdrawn = send(send(state, "file", first, 1000), "withdraw", first, 2000);
    expect(send(withdrawn, "verdict", first, 1000 + courtWaitMs)).toBe(withdrawn);
  });
  it("uses the backwards-readable review event and rejects malformed case actions", () => {
    const event = {
      peer: id,
      seq: 1,
      lc: 1,
      at: 501,
      body: {
        kind: "review" as const,
        round: 0,
        ready: true,
        appeal: { match, ticket: first, action: "file" as const },
      },
    };
    const encoded = encodeRoomMessage({ kind: "events", events: [event] });
    expect(decodeRoomMessage(encoded)).toEqual({ kind: "events", events: [event] });
    expect(decodeRoomMessage(encoded.replace('"file"', '"double"'))).toBeNull();
  });
});
