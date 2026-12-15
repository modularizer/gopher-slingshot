/** Appeal awards, shared holds, compatibility, and round convergence. */
import { describe, expect, it } from "vitest";
import {
  archivedCourtScore,
  courtWaitMs,
  applyRoomAppeal,
  hasCourtHold,
  type AppealCommand,
} from "./roomAppeals";
import { canSkipPodium, refreshRoomReview, setRoomReviewReady } from "./roomReview";
import { foldRoom, mergeEvents, nextEvent, type RoomEvent, type RoomEventBody } from "./roomLog";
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
const send = (state: RoomState, action: AppealCommand["action"], ticket: string, at: number) =>
  applyRoomAppeal(state, id, 0, at, { action, ticket, match });

describe("gopher small claims court", () => {
  it("keeps a capable host's first lobby revision free for invite settings", () => {
    const hello = nextEvent(
      [],
      id,
      {
        kind: "hello",
        name: "Torin",
        spectator: false,
        scoreAppeals: true,
        sharedCourt: true,
      },
      1000,
    );
    expect(foldRoom("COURT", [hello])).toMatchObject({
      phase: "lobby",
      revision: 0,
      players: [{ id, supportsSharedCourt: true }],
    });
  });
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
  it("cancels an already-running solo countdown as soon as an appeal is filed", () => {
    const start = room();
    const filed = send(start, "file", first, 20_500);
    expect(filed.replayGate?.ready).toEqual([id]);
    expect(filed.revealAdvanceAt).toBeNull();
    expect(hasCourtHold(filed)).toBe(true);
    const expired = refreshRoomReview(filed, 21_001);
    expect(advanceRoom(expired, 21_001)).toBe(expired);

    const paid = send(expired, "verdict", first, 20_500 + courtWaitMs);
    expect(paid.phase).toBe("reveal");
    expect(paid.round).toBe(0);
    expect(paid.results[0]?.score).toBe(80);
    expect(paid.players[0]?.total).toBe(80);
    expect(archivedCourtScore(79, 0, paid, id, 1)).toBe(80);
    expect(archivedCourtScore(80, 1, paid, id, 1)).toBe(80);
    expect(archivedCourtScore(79, 0, paid, id, 2)).toBe(79);
  });
  it("expires an abandoned non-shared case and starts a fresh countdown", () => {
    const start = room();
    const pending = send(start, "file", first, 20_500);
    const afterOldDeadline = refreshRoomReview(pending, 30_000);
    expect(afterOldDeadline.revealAdvanceAt).toBeNull();
    const expired = refreshRoomReview(pending, 95_501);
    expect(expired.scoreAppealCases).toEqual([]);
    expect(expired.revealAdvanceAt).toBe(105_501);
    expect(expired.players[0]?.total).toBe(79);
  });
  it("rejects skip attempts while a non-shared hearing is in progress", () => {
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
    const bothReady = setRoomReviewReady(appellantVote, 0, true, 21_020, other, true);
    expect(canSkipPodium(bothReady)).toBe(false);
    expect(advanceRoom(bothReady, 21_021)).toBe(bothReady);
    expect(send(bothReady, "verdict", first, 36_000).players[0]?.total).toBe(80);
  });

  it("blocks all advance paths for multiple hearings, then restarts a full countdown", () => {
    const initial = room();
    const player = initial.players[0];
    if (!player) throw new Error("Missing fixture player");
    const shot = initial.results[0];
    if (!shot) throw new Error("Missing fixture shot");
    const firstPlayer = { ...player, supportsSharedCourt: true as const, total: 99_999 };
    const two: RoomState = {
      ...initial,
      players: [firstPlayer, { ...firstPlayer, id: other }],
      results: [
        { ...shot, score: 99_999 },
        { ...shot, playerId: other },
      ],
      replayGate: { ready: [id, other], skip: [other], bypassAt: 60_000 },
    };
    const filed = send(two, "file", first, 20_000);
    const concurrent = applyRoomAppeal(filed, other, 0, 20_050, {
      action: "file",
      match,
      ticket: second,
    });
    expect(hasCourtHold(concurrent)).toBe(true);
    expect(concurrent.revealAdvanceAt).toBeNull();
    expect(concurrent.replayGate?.skip).toEqual([]);
    expect(canSkipPodium(setRoomReviewReady(concurrent, 0, true, 21_000, id, true))).toBe(false);
    expect(advanceRoom(concurrent, 21_001)).toBe(concurrent);
    const result = send(concurrent, "verdict", first, 36_000);
    expect(result.results[0]?.score).toBe(100_000);
    expect(result.players[0]?.total).toBe(100_000);
    expect(refreshRoomReview(result, 36_000).revealAdvanceAt).toBeNull();
    const done = applyRoomAppeal(result, other, 0, 36_051, {
      action: "verdict",
      match,
      ticket: second,
    });
    expect(refreshRoomReview(done, 36_051).revealAdvanceAt).toBe(56_551);
    const claimed = applyRoomAppeal(done, id, 0, 38_600, {
      match,
      ticket: second,
      action: "again",
    });
    expect(claimed.courtOffer).toMatchObject({ kind: "reserved", who: id });
    const repeat = send(claimed, "file", "repeatedappeal", 39_000);
    expect(advanceRoom(repeat, 56_551)).toBe(repeat);
    expect(refreshRoomReview(repeat, 114_001).revealAdvanceAt).toBe(132_001);
  });

  it("converges when an advance event reaches two peers before their overlapping filings", () => {
    let log: RoomEvent[] = [];
    function add(peer: string, at: number, body: RoomEventBody) {
      const event = nextEvent(log, peer, body, at);
      log = mergeEvents(log, [event]);
      return event;
    }
    const code = "COURT-TEST";
    for (const who of [id, other])
      add(who, 1000, {
        kind: "hello",
        name: who,
        spectator: false,
        scoreAppeals: true,
        sharedCourt: true,
      });
    add(id, 5000, { kind: "start", seed: 0 });
    for (const playerId of [id, other])
      add(playerId, 6000, {
        kind: "shot",
        round: 0,
        scored: { playerId, score: 79, rawScore: 72, status: "landed", missMeters: 1200, launch },
      });
    const current = foldRoom(code, log);
    const matchKey = current?.matchId;
    if (!matchKey) throw new Error("Fixture needs a match ID");
    expect(current.phase).toBe("reveal");
    for (const who of [id, other])
      add(who, 7000, { kind: "review", round: 0, ready: true, skip: true });
    const filing = add(id, 7100, {
      kind: "review",
      round: 0,
      ready: true,
      appeal: { match: matchKey, ticket: first, action: "file" },
    });
    const premature = add(other, 30_000, { kind: "advance", round: 0 });
    const before = log.filter((event) => event !== filing && event !== premature);
    const state = foldRoom(code, mergeEvents([...before, premature], [filing]));
    expect(state).toEqual(foldRoom(code, log));
    expect(state?.phase).toBe("reveal");
    add(id, 23_100, {
      kind: "review",
      round: 0,
      ready: true,
      appeal: { match: matchKey, ticket: first, action: "verdict" },
    });
    expect(foldRoom(code, log)).toMatchObject({
      revealAdvanceAt: 43_600,
      scoreAppealAwards: [{ who: id, round: 0, bonus: 1 }],
    });
    add(id, 43_601, { kind: "advance", round: 0 });
    expect(foldRoom(code, log)).toMatchObject({ phase: "aim", round: 1 });
  });

  it("arbitrates continue against a repeat, lets the observer win the repeat, and releases an abandoned choice", () => {
    const initial = room();
    const firstPlayer = initial.players[0];
    const firstShot = initial.results[0];
    if (!firstPlayer || !firstShot) throw new Error("Missing two-player fixture");
    const both: RoomState = {
      ...initial,
      players: [id, other].map((who) => ({ ...firstPlayer, id: who, supportsSharedCourt: true })),
      results: [id, other].map((who) => ({ ...firstShot, playerId: who })),
      replayGate: { ready: [id, other], bypassAt: 60_000, skip: [] },
    };
    const granted = send(send(both, "file", first, 1000), "verdict", first, 17_000);
    expect(send(granted, "proceed", first, 17_001)).toBe(granted);
    const decisive = send(granted, "proceed", first, 19_510);
    expect(canSkipPodium(decisive)).toBe(true);
    expect(
      applyRoomAppeal(decisive, other, 0, 19_511, { match, ticket: first, action: "again" }),
    ).toBe(decisive);

    const again = applyRoomAppeal(granted, other, 0, 19_510, {
      match,
      ticket: first,
      action: "again",
    });
    expect(again.courtOffer).toMatchObject({ kind: "reserved", who: other });
    expect(send(again, "proceed", first, 19_511)).toBe(again);
    expect(send(again, "file", second, 19_512)).toBe(again);
    expect(advanceRoom(again, 20_000)).toBe(again);
    const expired = refreshRoomReview(again, 31_511);
    expect(expired.courtOffer).toMatchObject({ kind: "open" });
    expect(expired.revealAdvanceAt).toBe(49_511);
    const fresh = applyRoomAppeal(again, other, 0, 20_000, {
      match,
      ticket: second,
      action: "file",
      evidence: "cookie",
    });
    expect(fresh.courtOffer).toBeUndefined();
    expect(fresh.scoreAppealCases?.[0]?.who).toBe(other);
  });
  it("denies glitch claims without a score change, then grants a cookie on retry", () => {
    const start = room();
    const current: RoomState = {
      ...start,
      players: start.players.map((player) => ({ ...player, supportsSharedCourt: true })),
    };
    const filed = applyRoomAppeal(current, id, 0, 1000, {
      action: "file",
      ticket: first,
      match,
      evidence: "glitch",
    });
    const denied = send(filed, "verdict", first, 1000 + courtWaitMs);
    expect(denied.players).toEqual(current.players);
    expect(denied.results).toEqual(current.results);
    expect(denied.scoreAppealAwards).toBeUndefined();
    expect(denied.courtRulings).toMatchObject([{ decision: "denied", evidence: "glitch" }]);
    const again = applyRoomAppeal(denied, id, 0, 1200 + courtWaitMs, {
      action: "file",
      ticket: second,
      match,
      evidence: "cookie",
    });
    const granted = send(again, "verdict", second, 1200 + courtWaitMs * 2);
    expect(granted.players[0]?.total).toBe(80);
    expect(granted.results[0]?.score).toBe(80);
    expect(granted.courtRulings).toMatchObject([{ decision: "granted", evidence: "cookie" }]);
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
    expect(
      decodeRoomMessage(encoded.replace('"action":"file"', '"action":"file","evidence":"glitch"')),
    ).not.toBeNull();
    expect(
      decodeRoomMessage(
        encoded.replace('"action":"file"', '"action":"verdict","evidence":"cookie"'),
      ),
    ).toBeNull();
    expect(
      decodeRoomMessage(encoded.replace('"action":"file"', '"action":"file","evidence":"bogus"')),
    ).toBeNull();
  });
});
