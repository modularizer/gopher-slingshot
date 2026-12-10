/** Versioned course planning gives every region room without changing classic course routes. */
import { describe, expect, it } from "vitest";
import { createRoom, configureRoom, startRoom } from "./room";
import { matchPlan } from "./roomCoursePlan";
import { randomizedCourseSeed } from "./roomCourseVariety";
import { citiesMixGroups, citiesMixId, worldMixGroups, worldMixId } from "./places/worldMix";
import { newWorldCities } from "./places/newWorldCities";
import { triviaClues, triviaGroups } from "./places/triviaClues";
import { placeById } from "./locations";

const room = createRoom("GLOBE", "host", "Jerry");
const region = (groups: readonly { ids: string[] }[], id: string) =>
  groups.findIndex((group) => group.ids.includes(id));

describe("diverse world and city routes", () => {
  it.each([
    [worldMixId, worldMixGroups],
    [citiesMixId, citiesMixGroups],
  ] as const)(
    "%s visits five different continents in five rounds across the normal seeded picker",
    (mode, groups) => {
      const lobby = configureRoom(room, mode, "photo-times-square", 5, true);
      const totals = Array.from({ length: groups.length }, () => 0);
      const distinct = new Set<string>();
      for (let i = 0; i < 72; i++) {
        const seeded = randomizedCourseSeed(lobby, i);
        const plan = matchPlan(lobby, seeded);
        if (!plan) throw Error("Missing course");
        const regions = plan.targetIds.map((id) => region(groups, id));
        expect(new Set(regions).size).toBe(5);
        expect(Math.min(...regions)).toBeGreaterThanOrEqual(0);
        for (const id of plan.targetIds) distinct.add(id);
        for (const r of regions) totals[r] = (totals[r] ?? 0) + 1;
        expect(startRoom(lobby, seeded).targetIds).toEqual(plan.targetIds);
      }
      expect(Math.min(...totals)).toBeGreaterThan(42);
      expect(distinct.size).toBeGreaterThan(60);
    },
  );

  it("makes the new offline cities usable and avoids repeats in a ten-round game", () => {
    expect(newWorldCities.length).toBe(60);
    for (const { id } of newWorldCities) expect(placeById(id)).toBeDefined();
    const lobby = configureRoom(room, citiesMixId, "city-nairobi", 10, true);
    for (let seed = 0; seed < 48; seed++) {
      const plan = matchPlan(lobby, seed);
      if (!plan) throw Error("Missing course");
      const regions = plan.targetIds.map((id) => region(citiesMixGroups, id));
      expect(new Set(regions.slice(0, 6)).size).toBe(6);
      expect(new Set(plan.targetIds).size).toBe(10);
      expect(regions[5]).not.toBe(regions[6]);
      expect(plan.targetIds).not.toContain("city-nairobi");
    }
  });

  it("assigns actual geography answers to five different Trivia regions", () => {
    const lobby = configureRoom(room, "trivia", "photo-times-square", 5, true);
    const plan = matchPlan(lobby, 479);
    if (!plan) throw Error("Missing course");
    const regions = plan.targetIds.map((id) =>
      triviaGroups.findIndex((group) => group.includes(id)),
    );
    expect(new Set(regions).size).toBe(5);
    expect(Math.min(...regions)).toBeGreaterThanOrEqual(0);
    for (const id of plan.targetIds) expect(triviaClues[id]).toBeTruthy();
  });
});
