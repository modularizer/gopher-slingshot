/** Every trivia question must resolve to a playable destination. */
import { describe, expect, it } from "vitest";
import { placeById } from "../locations";
import { triviaClues, triviaIds } from "./triviaClues";

describe("offline geography trivia", () => {
  it("maps distinct questions to real, playable locations", () => {
    expect(triviaIds.length).toBeGreaterThanOrEqual(24);
    expect(new Set(Object.values(triviaClues)).size).toBe(triviaIds.length);
    for (const id of triviaIds) {
      expect(placeById(id), id).toBeDefined();
      expect(triviaClues[id], id).toMatch(/\?$/);
    }
  });
});
