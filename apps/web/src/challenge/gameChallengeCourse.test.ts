/** Full-game links preserve course order, settings and shareable totals without recording GPS. */
import { describe, expect, it } from "vitest";
import { longRouteScoringRule } from "@gopher/engine";
import { createRoom } from "../room";
import type { ArchivedShot } from "../matchHistory";
import { readRoute } from "../roomRouting";
import { triviaCategories } from "../places/triviaCategories";
import { gameChallengeFor } from "./gameChallengeCourse";
import { challengePath, challengeSender, decodeChallenge } from "./shotChallenge";

function fixture() {
  const room = createRoom("ROOM", "me", "Ranger");
  const state = {
    ...room,
    phase: "complete" as const,
    rounds: 2,
    difficulty: "expert" as const,
    shotMode: "both" as const,
    compassAllowed: false,
    scoringRule: longRouteScoringRule,
    players: room.players.map((player) => ({ ...player, total: 104_821 })),
  };
  const shots: ArchivedShot[] = [
    {
      round: 2,
      originId: "geo:gps:45.12345,-121.12345",
      targetId: "dc",
      score: 321,
      tolerance: 1,
      launch: { launcherId: "planet", azimuthDeg: 192.55, elevationDeg: 12, power: 0.25 },
    },
    {
      round: 1,
      originId: "photo-times-square",
      targetId: "alhambra",
      score: 104_500,
      tolerance: 1,
    },
  ];
  return { state, shots };
}

describe("full-game challenges", () => {
  it("reuses the challenge route, keeps exact round order and official total, and redacts launch inputs", () => {
    const { state, shots } = fixture();
    const challenge = gameChallengeFor(state, "me", shots);
    expect(challenge).toBeDefined();
    if (!challenge) return;
    const url = new URL(challengePath("/gopher/", challenge), "https://example.test");
    expect(url.searchParams.get("v")).toBe("2");
    expect(url.href).not.toMatch(/geo|45\.12345|192\.55/);
    const route = readRoute(url, "/gopher/", () => "FAIL");
    expect(route).toMatchObject({
      screen: "challenge",
      challenge: {
        score: 104_821,
        rule: longRouteScoringRule,
        game: {
          difficulty: "expert",
          mode: "both",
          compassAllowed: false,
          rounds: [
            { originId: "photo-times-square", targetId: "alhambra" },
            { originId: "sf", targetId: "dc", originMode: "personal" },
          ],
        },
      },
    });
  });

  it("forwards the same course with an added challenge score and rejects tampered course headers", () => {
    const { state, shots } = fixture();
    const challenge = gameChallengeFor(state, "me", shots);
    if (!challenge) throw new Error("Expected a challenge");
    const url = new URL(
      challengePath("/", { ...challenge, previous: [{ name: "Gus", score: 80_001 }] }),
      "https://example.test",
    );
    const parsed = decodeChallenge(url.searchParams, url.hash);
    expect(parsed?.game).toEqual(challenge.game);
    expect(parsed && challengeSender(parsed)).toMatchObject({ name: "Gus", score: 80_001 });
    url.searchParams.set("t", "dc");
    expect(decodeChallenge(url.searchParams, url.hash)).toBeUndefined();
    url.searchParams.delete("g");
    expect(decodeChallenge(url.searchParams, url.hash)).toBeUndefined();
  });

  it("retains built-in trivia questions, not literal answers in the course", () => {
    const trivia = triviaCategories.find(({ ids }) => ids.length >= 2);
    const { state, shots } = fixture();
    const [first, second] = trivia?.ids ?? [];
    if (!trivia || !first || !second) throw new Error("Missing trivia fixture");
    const challenge = gameChallengeFor({ ...state, modeId: trivia.id }, "me", [
      { ...shots[0], round: 1, originId: "sf", targetId: first, score: 0, tolerance: 1 },
      { ...shots[1], round: 2, originId: "sf", targetId: second, score: 0, tolerance: 1 },
    ]);
    if (!challenge) throw new Error("Expected a trivia challenge");
    const url = new URL(challengePath("/", challenge), "https://example.test");
    expect(url.searchParams.has("t")).toBe(false);
    expect(url.searchParams.get("g")).toMatch(/q:/);
    expect(
      decodeChallenge(url.searchParams)?.game?.rounds.map(({ trivia: clue }) => clue?.targetId),
    ).toEqual([first, second]);
  });

  it("never makes a misleading link for incomplete or nonportable courses", () => {
    const { state, shots } = fixture();
    expect(gameChallengeFor(state, "me", shots.slice(0, 1))).toBeUndefined();
    expect(
      gameChallengeFor(
        state,
        "me",
        shots.map((shot) => ({ ...shot, targetId: "private-target" })),
      ),
    ).toBeUndefined();
    expect(gameChallengeFor(state, "spectator", shots)).toBeUndefined();
  });
});
