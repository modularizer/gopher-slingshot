/** Round music is claimed once per local match and is never a prewarming cue. */
import { describe, expect, it } from "vitest";
import { claimRoundIntro, roundIntroMatch } from "./roundIntro";

const opening = { code: "ROOM", phase: "aim", round: 0, matchSerial: 4, matchSeed: 12 } as const;

describe("round intro scope", () => {
  it("only qualifies an active first round", () => {
    expect(roundIntroMatch(opening, true)).toBeDefined();
    expect(roundIntroMatch(opening, false)).toBeUndefined();
    expect(roundIntroMatch({ ...opening, round: 1 }, true)).toBeUndefined();
    expect(roundIntroMatch({ ...opening, phase: "lobby" }, true)).toBeUndefined();
    expect(roundIntroMatch({ ...opening, phase: "reveal" }, true)).toBeUndefined();
  });

  it("remembers the match for reload, and gives a rematch its own cue", () => {
    const local = new Map<string, string>();
    const storage = {
      getItem: (key: string) => local.get(key) ?? null,
      setItem: (key: string, value: string) => local.set(key, value),
    };
    const match = roundIntroMatch(opening, true) ?? "";
    expect(claimRoundIntro(match, storage)).toBe(true);
    expect(claimRoundIntro(match, storage)).toBe(false);
    expect(local.get("gopher-round-intro-v1")).toBe(JSON.stringify([match]));
    const rematch = roundIntroMatch({ ...opening, matchSerial: 8 }, true) ?? "";
    expect(claimRoundIntro(rematch, storage)).toBe(true);
  });

  it("doesn't replay a match already marked on disk", () => {
    const match = roundIntroMatch({ ...opening, code: "RELOADED" }, true) ?? "";
    const storage = {
      getItem: () => JSON.stringify([match]),
      setItem: () => {
        throw new Error("should not write");
      },
    };
    expect(claimRoundIntro(match, storage)).toBe(false);
  });
});
