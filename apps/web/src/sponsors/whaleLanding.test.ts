/** Whale Express is a sparse finishing touch, never a derivative of ranked scores. */
import { describe, expect, it } from "vitest";
import { availableReplayCameos, cameoForReplay, type ReplayCameo } from "./cameoSchedule";
import { landingCutId, landingCutLeadSeconds, landingGagSeconds } from "./landingGagPolicy";

describe("Blue Whale Express policy", () => {
  it("is only eligible for ocean flight and dig presentations", () => {
    expect(availableReplayCameos("flight", "ocean")).toContain("whale-express");
    expect(availableReplayCameos("flight", "open")).not.toContain("whale-express");
    expect(availableReplayCameos("flight", undefined)).not.toContain("whale-express");
    expect(availableReplayCameos("tunnel", "ocean")).toContain("whale-express");
    expect(availableReplayCameos("tunnel", "forest")).not.toContain("whale-express");
    expect(landingCutId("whale-express")).toBe("whale-express");
    expect(landingCutLeadSeconds("whale-express")).toBeLessThan(0);
    expect(landingCutLeadSeconds("volcano")).toBe(1);
    expect(landingGagSeconds["whale-express"]).toBe(10.72);
  });

  it("keeps the clean opening and uses the whale only occasionally, at most once per match", () => {
    const choices = availableReplayCameos("flight", "ocean");
    let visits = 0;
    for (let seed = 0; seed < 160; seed++) {
      const used: ReplayCameo[] = [];
      for (let round = 0; round < 5; round++) {
        const next = cameoForReplay(round, 5, seed, choices, used);
        if (round === 0) expect(next).toBeUndefined();
        if (next) used.push(next);
      }
      const appearances = used.filter((id) => id === "whale-express").length;
      expect(appearances).toBeLessThanOrEqual(1);
      visits += appearances;
    }
    expect(visits).toBeGreaterThan(5);
    expect(visits).toBeLessThan(120);
  });
});
