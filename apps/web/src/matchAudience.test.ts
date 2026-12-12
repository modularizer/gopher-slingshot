/** Larger match populations must not silently become exhaustive player tables. */
import { expect, it } from "vitest";
import { allowFullList, chooseRoster, countText, matchesAudience, rankText } from "./matchAudience";

it("allows full known rosters through 100, and never calls a partial feed complete", () => {
  expect(allowFullList(100)).toBe(true);
  expect(allowFullList(101)).toBe(false);
  expect(allowFullList(28, true)).toBe(false);
  const members = Array.from({ length: 106 }, (_, id) => ({ id: id.toString() }));
  const visible = chooseRoster(members, "104");
  expect(visible).toHaveLength(12);
  expect(visible.at(-1)?.id).toBe("104");
  expect(chooseRoster(members.slice(0, 50), undefined)).toHaveLength(50);
});

it("marks estimated populations, pending single ranks, and rank ranges", () => {
  expect(countText({ value: 1_000_000, exact: false }, true)).toBe("≈1M");
  expect(countText({ value: 1_000_000, exact: false })).toBe("About 1,000,000");
  expect(countText({ value: 1_000_001, exact: true })).toBe("1,000,001");
  expect(rankText({ best: 12, worst: 27 }, true)).toBe("12–27");
  expect(rankText({ best: 12, worst: 12 }, false)).toBe("≈ #12");
  expect(rankText({ best: 12, worst: 12 }, true)).toBe("#12");
});

it("does not mix standings from a prior match into a new round", () => {
  const old = { roomCode: "room", matchId: "room:1:0", count: { value: 50, exact: true } };
  expect(matchesAudience(old, "room:1:0")).toBe(true);
  expect(matchesAudience(old, "room:2:1")).toBe(false);
  expect(matchesAudience(old, undefined)).toBe(false);
});
