/** Reservation rules apply to thumbnails, arrows, drag stops and a live remote claim. */
import { describe, expect, it } from "vitest";
import { costumes } from "./costumes";
import {
  dragSpotlight,
  findSpotlight,
  focusableCostume,
  wardrobeSpotlight,
} from "./wardrobeSpotlight";

describe("reserved spotlight stops", () => {
  it("skips consecutive reservations in both directions, including the roster seam", () => {
    const occupied = new Set(["classic", "pilot", "athlete"]);
    const allows = (index: number): boolean => focusableCostume(index, occupied);
    expect(findSpotlight(19, 1, 20, allows)).toBe(2);
    expect(findSpotlight(1, -1, 20, allows)).toBe(18);
  });

  it("rejects a reserved shared link and reconciles a remote claim on the browsed seat", () => {
    const occupied = new Set(["pilot", "engineer"]);
    expect(wardrobeSpotlight(undefined, ["pilot", "athlete"], occupied)).toBe(19);
    expect(wardrobeSpotlight(2, ["classic", "pilot"], occupied)).toBe(0);
    expect(wardrobeSpotlight(3, ["classic", "pilot"], occupied)).toBe(3);
  });

  it("falls back to no spotlight when there are more players than available costumes", () => {
    const occupied = new Set(costumes.map(({ id }) => id));
    expect(wardrobeSpotlight(undefined, ["classic"], occupied)).toBeUndefined();
  });

  it("cannot hold a claimed snap point during a drag or at release", () => {
    const allows = (index: number): boolean => index !== 1 && index !== 19;
    expect(dragSpotlight(0.25, 0, 20, allows)).toBe(0.25);
    expect(dragSpotlight(0.9, 0, 20, allows)).toBe(2);
    expect(dragSpotlight(19.1, 0, 20, allows)).toBe(18);
  });
});
