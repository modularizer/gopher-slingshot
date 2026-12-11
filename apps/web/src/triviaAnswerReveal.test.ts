/** Keep the answer/target beats isolated from aiming and the scored globe. */
import { statSync } from "node:fs";
import clips from "./triviaAnswerNarration.json";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { isTriviaAnswerRound, TriviaAnswerReveal } from "./TriviaAnswerReveal";
import { placeById } from "./locations";
import { getTriviaQuestion, triviaIds } from "./places/triviaClues";
import { triviaCategories } from "./places/triviaCategories";
import catalog from "./places/triviaAnswerFacts.json";
import { triviaAnswerFact, triviaAnswerNarration } from "./triviaAnswerDetails";
import { triviaGlobePoint } from "./triviaGlobeProjection";

const place = {
  id: "lake-victoria",
  name: "Lake Victoria",
  locale: "Uganda, Kenya and Tanzania",
  point: { latitudeDeg: -1, longitudeDeg: 33, heightMeters: 0 },
};
const noop = () => undefined;

describe("trivia answer reveal", () => {
  it("only allows the answer on a revealed trivia round", () => {
    expect(isTriviaAnswerRound({ phase: "aim", modeId: "trivia" }, place)).toBe(false);
    expect(isTriviaAnswerRound({ phase: "reveal", modeId: "world" }, place)).toBe(false);
    expect(isTriviaAnswerRound({ phase: "reveal", modeId: "trivia" }, place)).toBe(true);
    const category = { ...place, id: "trivia-nature-lake-victoria" };
    expect(isTriviaAnswerRound({ phase: "reveal", modeId: "trivia-mixed" }, category)).toBe(true);
    expect(isTriviaAnswerRound({ phase: "reveal", modeId: "trivia-sports" }, category)).toBe(false);
  });

  it("shows the answer, fun fact, and target-only globe on the same card", () => {
    const answer = renderToStaticMarkup(
      createElement(TriviaAnswerReveal, { target: place, onDone: noop }),
    );
    expect(answer).toContain("The answer was");
    expect(answer).toContain("Lake Victoria");
    expect(answer).toContain("Fun fact:");
    expect(answer).toContain("The Victoria Nile");
    expect(answer).toContain("Earth centered on Lake Victoria");
    expect(answer).toContain("1.00° S · 33.00° E");
    expect(answer).toContain("Show shot results");
    expect(answer).toContain("Replay answer");
  });

  it("has a short fact for every modern and legacy answer", () => {
    const clues = new Map(triviaIds.map((id) => [id, getTriviaQuestion("trivia", id)]));
    for (const mode of triviaCategories) {
      for (const id of mode.ids) clues.set(id, getTriviaQuestion(mode.id, id));
    }
    expect(Object.keys(catalog).sort()).toEqual([...clues.keys()].sort());
    for (const [id, clue] of clues) {
      const target = placeById(id);
      if (!target) throw new Error(`Unknown Trivia answer ${id}`);
      const fact = triviaAnswerFact(target);
      expect(fact, id).toMatch(/^.{34,130}[.!?][”]?$/u);
      expect(fact, id).not.toBe(target.locale);
      expect(fact, id).not.toBe(clue);
      expect(triviaAnswerNarration(target), id).toContain(fact ?? "Missing fact");
    }
  });

  it("packages the exact spoken answer and fact for every revealed target", () => {
    const spoken = new Set(
      Object.keys(catalog).map((id) => {
        const target = placeById(id);
        if (!target) throw Error(`Unknown Trivia answer ${id}`);
        return triviaAnswerNarration(target);
      }),
    );
    expect(new Set(Object.keys(clips))).toEqual(spoken);
    for (const [line, clip] of Object.entries(clips)) {
      expect(clip.durationMs, line).toBeGreaterThan(2000);
      expect(clip.file, line).toMatch(/^[a-f0-9]{20}\.mp3$/u);
      expect(
        statSync(new URL(`../public/audio/trivia/${clip.file}`, import.meta.url)).size,
        line,
      ).toBeGreaterThan(1000);
    }
  });

  it("does not mistake Cairo's sports answer for the Great Pyramid", () => {
    const cairo = placeById("trivia-sports-cairo");
    if (!cairo) throw new Error("Expected the Cairo sports answer");
    expect(triviaAnswerFact(cairo)).toContain("Nasser Stadium");
    expect(triviaAnswerNarration(cairo)).not.toContain("Pyramid");
  });
});

describe("answer globe projection", () => {
  it("centers the actual target and wraps the Pacific seam", () => {
    const target = { latitudeDeg: -34, longitudeDeg: 179 };
    expect(triviaGlobePoint(target, 0, 0)?.latitudeDeg).toBeCloseTo(target.latitudeDeg);
    expect(triviaGlobePoint(target, 0, 0)?.longitudeDeg).toBeCloseTo(target.longitudeDeg);
    expect(triviaGlobePoint(target, 0.5, 0)?.longitudeDeg).toBeLessThan(-140);
    expect(triviaGlobePoint(target, -1, -1)).toBeUndefined();
  });

  it("keeps north up and centers either pole without NaN", () => {
    const target = { latitudeDeg: 0, longitudeDeg: 0 };
    expect(triviaGlobePoint(target, 0, 0.5)?.latitudeDeg).toBeCloseTo(30);
    expect(triviaGlobePoint({ ...target, latitudeDeg: 90 }, 0, 0)?.latitudeDeg).toBeCloseTo(90);
    expect(triviaGlobePoint({ ...target, latitudeDeg: -90 }, 0, 0)?.latitudeDeg).toBeCloseTo(-90);
  });
});
