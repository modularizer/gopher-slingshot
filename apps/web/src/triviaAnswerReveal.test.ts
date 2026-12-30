/** Keep the answer/target beats isolated from aiming and the scored globe. */
import { statSync } from "node:fs";
import clips from "./triviaAnswerNarration.json";
import questionClips from "./triviaNarration.json";
import { triviaAnswerPhoto } from "./triviaPhotoCatalog";
import photoCatalog from "./places/triviaAnswerPhotos.json";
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

  it("preserves the recorded answer bank and does not point a recording at a different answer", () => {
    const spoken = new Set(
      Object.keys(catalog).map((id) => {
        const target = placeById(id);
        if (!target) throw Error(`Unknown Trivia answer ${id}`);
        return triviaAnswerNarration(target);
      }),
    );
    expect(Object.keys(clips).length).toBeGreaterThanOrEqual(203);
    expect(Object.keys(clips).every((line) => spoken.has(line))).toBe(true);
    for (const [line, clip] of Object.entries(clips)) {
      expect(clip.durationMs, line).toBeGreaterThan(2000);
      expect(clip.file, line).toMatch(/^[a-f0-9]{20}\.mp3$/u);
      expect(
        statSync(new URL(`../public/audio/trivia/${clip.file}`, import.meta.url)).size,
        line,
      ).toBeGreaterThan(1000);
    }
  });

  it("preserves all recorded question clues when the bank expands", () => {
    const questions = new Set(triviaIds.map((id) => getTriviaQuestion("trivia", id)));
    for (const category of triviaCategories) {
      for (const id of category.ids) questions.add(getTriviaQuestion(category.id, id));
    }
    expect(Object.keys(questionClips).length).toBeGreaterThanOrEqual(215);
    expect(Object.keys(questionClips).every((line) => questions.has(line))).toBe(true);
  });

  it("has an attributed photograph for every bundled geography answer", () => {
    const expected = new Set([...triviaIds, ...triviaCategories.flatMap(({ ids }) => ids)]);
    expect(Object.keys(photoCatalog).sort()).toEqual([...expected].sort());
    for (const id of expected) {
      const photo = triviaAnswerPhoto(id);
      expect(photo?.url, id).toMatch(
        /^https:\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//u,
      );
      expect(photo?.source, id).toMatch(/^https:\/\/commons\.wikimedia\.org\//u);
      expect(photo?.author, id).toBeTruthy();
      expect(photo?.title, id).toBeTruthy();
      expect(photo?.license, id).toMatch(/^(?:CC BY|CC0|Public domain|PDM|FAL)/u);
    }
  });

  it("uses a verified photo of the named answer, never the clue", () => {
    const photo = triviaAnswerPhoto("lake-victoria");
    expect(photo?.url).toMatch(
      /^https:\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//u,
    );
    expect(photo?.source).toMatch(/^https:\/\/commons\.wikimedia\.org\//u);
    expect(photo?.author).toBeTruthy();
    expect(photo?.license).toBeTruthy();
    expect(triviaAnswerPhoto("custom-trivia-unknown")).toBeUndefined();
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
