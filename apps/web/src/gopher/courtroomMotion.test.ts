/** The visible gavel lands precisely at the verdict beat. */
import { describe, expect, it } from "vitest";
import { courtEndSeconds, courtMotion, courtStrikeSeconds } from "./courtroomMotion";

describe("courtroom appeal staging", () => {
  it("swipes the cookie before the raised gavel hits the block", () => {
    expect(courtMotion(0).arriving).toBe(0);
    expect(courtMotion(2.48).papers).toBe(1);
    expect(courtMotion(5.65).stamp).toBe(1);
    expect(courtMotion(9.18).sniff).toBeGreaterThan(0.9);
    expect(courtMotion(14.23)).toMatchObject({ pocket: 1, lift: 1 });
    expect(courtMotion(courtStrikeSeconds - 0.03).lift).toBeGreaterThan(0);
    expect(courtMotion(courtStrikeSeconds).lift).toBe(0);
    expect(courtMotion(courtEndSeconds).judgy).toBe(1);
  });
});
