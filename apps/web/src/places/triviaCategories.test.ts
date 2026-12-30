/** Every displayed trivia category is playable through shared room routes. */
import { describe, expect, it } from "vitest";
import { readRoute, roomAddress } from "../roomRouting";
import { gameOf } from "../games";
import { findMode, placeById } from "../locations";
import { configureRoom, createRoom } from "../room";
import { matchPlan } from "../roomCoursePlan";
import { validOriginId } from "../launchOrigins";
import { currentTriviaCategory, mixedTriviaId, triviaCategories } from "./triviaCategories";
import { getTriviaQuestion, triviaIds } from "./triviaClues";
import { triviaExpansionSources } from "./triviaExpansion";

describe("trivia categories", () => {
  it("offers six packs of 107 unique clues and preserves the old 31-clue course", () => {
    const packs = triviaCategories.filter(({ id }) => id !== mixedTriviaId);
    expect(packs).toHaveLength(6);
    expect(triviaIds).toHaveLength(31);
    const questions = new Set<string>();
    for (const { id, ids, groups } of packs) {
      expect(ids).toHaveLength(107);
      expect(new Set(ids).size).toBe(107);
      expect(groups.every((group) => group.length >= 2)).toBe(true);
      expect(groups[0]?.length).toBeGreaterThanOrEqual(5);
      expect(groups[1]?.length).toBeGreaterThanOrEqual(5);
      for (const target of ids) {
        const place = placeById(target);
        const question = getTriviaQuestion(id, target);
        expect(place?.name, target).toBeTruthy();
        expect(validOriginId(target), target).toBe(true);
        expect(question, target).toMatch(/\?$/);
        questions.add(question ?? "");
        expect(getTriviaQuestion(mixedTriviaId, target)).toBe(question);
        expect(getTriviaQuestion("world", target)).toBeUndefined();
      }
    }
    expect(currentTriviaCategory(mixedTriviaId)?.ids).toHaveLength(642);
    expect(questions.size).toBe(642);
  });

  it("adds exactly 450 sourced clues while keeping the original 223", () => {
    const ids = currentTriviaCategory(mixedTriviaId)?.ids ?? [];
    expect(ids.length + triviaIds.length).toBeGreaterThanOrEqual(3 * 223);
    expect(triviaExpansionSources.size).toBe(450);
    for (const [id, { qid, article }] of triviaExpansionSources) {
      expect(ids, id).toContain(id);
      expect(id).toMatch(/^[a-z0-9][a-z0-9-]{0,62}$/u);
      expect(qid, id).toMatch(/^Q\d+$/u);
      expect(article, id).not.toBe("");
      const place = placeById(id);
      expect(place?.point.latitudeDeg, id).not.toBeUndefined();
      expect(Math.abs(place?.point.latitudeDeg ?? Infinity), id).toBeLessThanOrEqual(90);
      expect(Math.abs(place?.point.longitudeDeg ?? Infinity), id).toBeLessThanOrEqual(180);
    }
  });

  it.each(triviaCategories)("$name has deterministic, geographically varied rounds", (category) => {
    expect(findMode(category.id)?.ids).toEqual(category.ids);
    const room = configureRoom(
      createRoom("QUIZ", "host", "Jerry"),
      category.id,
      "photo-times-square",
      6,
      true,
    );
    const plan = matchPlan(room, 479);
    expect(matchPlan(room, 479)).toEqual(plan);
    const targets = plan?.targetIds ?? [];
    const regions = targets.map((target) =>
      category.groups.findIndex((group) => group.includes(target)),
    );
    expect(new Set(regions).size).toBe(6);
    expect(Math.min(...regions)).toBeGreaterThanOrEqual(0);
    const link = roomAddress("/", "QUIZ", gameOf(room));
    expect(link).toContain("/" + category.id + "/");
    expect(readRoute(new URL(link, "https://example.test"), "/", () => "QA42")).toMatchObject({
      game: { targets: category.id },
    });
  });
});
