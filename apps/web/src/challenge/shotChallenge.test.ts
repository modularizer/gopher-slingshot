/** Challenge URLs stay small, one-shot, and free of personal location data. */
import { describe, expect, it } from "vitest";
import { longRouteScoringRule } from "@gopher/engine";
import {
  challengeForReview,
  challengePath,
  decodeChallenge,
  safeCourse,
  type ShotChallenge,
} from "./shotChallenge";
import { challengeTriviaFor } from "./challengeTrivia";
import { triviaCategories } from "../places/triviaCategories";
import { randomChallengeCostume, takenChallengeCostumes } from "./challengeCharacters";
import { readRoute } from "../roomRouting";
import { createRoom } from "../room";
import { resolveOrigin } from "../launchOrigins";
import { reconstructRoomShot } from "../roomShotReplay";

const example: ShotChallenge = {
  name: "Scout",
  originId: "sf",
  targetId: "dc",
  score: 2234,
  tolerance: 0.5,
  mode: "launch",
  rule: longRouteScoringRule,
  substituted: false,
};
function challengeUrl(value = example): URL {
  return new URL(challengePath("/gopher/", value), "https://example.test");
}

describe("shared shot challenge", () => {
  it("links straight into a single challenge on the deployment base", () => {
    const url = challengeUrl();
    expect(readRoute(url, "/gopher/", () => "TEST")).toEqual({
      screen: "challenge",
      challenge: example,
    });
    expect([...url.searchParams.keys()].sort()).toEqual([
      "a",
      "c",
      "m",
      "n",
      "o",
      "r",
      "s",
      "t",
      "v",
    ]);
  });
  it("keeps public courses and substitutes both private start and private targets", () => {
    expect(safeCourse("sf", "dc")).toEqual({ originId: "sf", targetId: "dc" });
    expect(safeCourse("geo:gps:private", "dc")).toEqual({ originId: "sf", targetId: "dc" });
    expect(safeCourse("geo:gps:private", "cp:private")).toEqual({
      originId: "sf",
      targetId: "photo-times-square",
    });
    expect(safeCourse("geo:gps:private", "sf")).toEqual({
      originId: "photo-times-square",
      targetId: "sf",
    });
  });
  it("carries an opaque trivia key instead of the answer in the URL", () => {
    const target = triviaCategories[0]?.ids[0] ?? "";
    const quiz = challengeTriviaFor("trivia-mixed", target);
    if (!quiz) throw new Error("Missing test clue");
    const url = challengeUrl({ ...example, targetId: target, trivia: quiz });
    expect(url.searchParams.get("q")).toBe(quiz.key);
    expect(url.searchParams.has("t")).toBe(false);
    expect(url.href).not.toContain(target);
    expect(decodeChallenge(url.searchParams)?.trivia).toEqual(quiz);
    url.searchParams.set("q", "tampere");
    expect(decodeChallenge(url.searchParams)).toBeUndefined();
  });
  it("preserves every known name, score and character, and excludes occupied costumes", () => {
    const values = [
      { name: "Moxie", score: 241, costume: "pilot" },
      { name: "Scout 🐿️", score: 1005, preset: true, costume: "engineer" },
    ];
    const chained: ShotChallenge = {
      ...example,
      originMode: "personal",
      costume: "classic",
      previous: values,
    };
    const url = challengeUrl(chained);
    expect(url.searchParams.get("p")).toBe("1");
    expect(url.hash).toMatch(/^#scores=/u);
    expect(url.href).not.toContain("geo:");
    expect(readRoute(url, "/gopher/", () => "TEST")).toEqual({
      screen: "challenge",
      challenge: chained,
    });
    expect([...takenChallengeCostumes(chained)]).toEqual(["classic", "pilot", "engineer"]);
    const random = randomChallengeCostume(chained, () => 0);
    expect(takenChallengeCostumes(chained).has(random)).toBe(false);
  });
  it("shares the awarded round score rather than the raw reconstruction", () => {
    const room = createRoom("COURT", "player", "Scout");
    const me = room.players[0];
    const origin = resolveOrigin("sf");
    const target = resolveOrigin("dc");
    if (!me || !origin || !target) throw new Error("missing challenge fixture");
    const launch = { launcherId: "planet", azimuthDeg: 93, elevationDeg: 30, power: 0.5 };
    const revealed = reconstructRoomShot(
      launch,
      origin,
      target,
      room.toleranceDegrees,
      room.scoringRule,
    );
    if (!revealed) throw new Error("missing shot");
    const score = revealed.adjusted.score + 100_000;
    const state = {
      ...room,
      results: [
        {
          playerId: me.id,
          score,
          rawScore: revealed.raw.score,
          missMeters: null,
          status: revealed.adjusted.status,
          launch,
        },
      ],
    };
    const challenge = challengeForReview({ state, me, origin, target, revealed });
    if (!challenge) throw new Error("missing challenge");
    const url = challengeUrl({
      ...challenge,
      previous: [{ name: "Judge", score: Number.MAX_SAFE_INTEGER }],
    });
    expect(decodeChallenge(url.searchParams, url.hash)).toMatchObject({
      score,
      previous: [{ name: "Judge", score: Number.MAX_SAFE_INTEGER }],
    });
    url.searchParams.set("s", "9007199254740992");
    expect(decodeChallenge(url.searchParams)).toBeUndefined();
  });

  it("rejects coordinates, invalid scores and malformed rules", () => {
    for (const [key, value] of [
      ["o", "geo:gps:41:-118"],
      ["s", "NaN"],
      ["r", "999"],
      ["m", "both"],
      ["a", "6"],
    ] as const) {
      const { searchParams } = challengeUrl();
      searchParams.set(key, value);
      expect(decodeChallenge(searchParams)).toBeUndefined();
    }
  });
});
