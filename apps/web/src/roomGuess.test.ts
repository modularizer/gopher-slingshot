/** Recover valid room settings from malformed game addresses. */
import { describe, expect, it } from "vitest";
import { guessRoom } from "./roomGuess";

const guess = (path: string) => guessRoom(new URL("https://x" + path), "/");

describe("guessRoom", () => {
  it("reads every setting in front of an unusable room code", () => {
    expect(guess("/me/stadiums/7/hc/bad_code!")).toEqual({
      game: { origins: "me", targets: "stadiums", rounds: 7, difficulty: "hard" },
    });
  });

  it("is case-insensitive and finds a difficulty, rounds or set in any order it was written", () => {
    expect(guess("/CITIES/World/NC/oops!")?.game).toEqual({
      origins: "cities",
      targets: "world",
      difficulty: "expert",
    });
  });

  it("does not take a digit-only room code for the number of rounds", () => {
    expect(guess("/me/world/12345678/bad!")?.game.rounds).toBeUndefined();
    expect(guess("/me/world/3/bad!")?.game.rounds).toBe(3);
  });

  it("reads a public lobby's player limits and solo and seed options", () => {
    expect(guess("/me/world/5/hc/public-2-4/typo!")).toMatchObject({
      visibility: "public",
      players: { min: 2, max: 4 },
    });
    expect(guess("/me/world/5/bad!?solo=1&seed=1A2b")).toMatchObject({
      visibility: "solo",
      seed: "00001a2b",
    });
  });

  it("keeps 'everyone's locations' to one destination and no round count", () => {
    const each = guess("/each/stadiums/6/bad!")?.game;
    expect(each?.origins).toBe("each");
    expect(each?.rounds).toBeUndefined();
    expect(each?.targets).not.toBe("stadiums");
  });

  it("returns nothing when the link names no setting", () => {
    expect(guess("/bad_code!")).toBeUndefined();
    expect(guess("/")).toBeUndefined();
  });

  it("honours the site's base path", () => {
    expect(guessRoom(new URL("https://x/slings/me/usa/3/zz!"), "/slings/")?.game.rounds).toBe(3);
  });
});
