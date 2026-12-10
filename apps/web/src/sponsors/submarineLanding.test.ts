/** The submarine replaces only the epilogue of an actual scored ocean splash. */
import { describe, expect, it } from "vitest";
import { availableReplayCameos, cameoForReplay } from "./cameoSchedule";
import {
  isScoredOceanCut,
  landingCutId,
  landingCutLeadSeconds,
  landingGagSeconds,
} from "./landingGagPolicy";

describe("Yellow Submarine", () => {
  it("supplies the cut for ocean flights and digs while keeping the splash before its flight intro", () => {
    expect(availableReplayCameos("flight", "ocean")).toContain("yellow-submarine");
    expect(availableReplayCameos("flight", "forest")).not.toContain("yellow-submarine");
    expect(availableReplayCameos("flight", undefined)).not.toContain("yellow-submarine");
    expect(availableReplayCameos("tunnel", "ocean")).toContain("yellow-submarine");
    expect(availableReplayCameos("tunnel", "forest")).not.toContain("yellow-submarine");
    expect(isScoredOceanCut(landingCutId("yellow-submarine"))).toBe(true);
    expect(landingCutLeadSeconds("yellow-submarine")).toBe(-0.36);
    expect(landingGagSeconds["yellow-submarine"]).toBe(9.08);
  });
  it("never repeats an already-used cut or replaces the first landing", () => {
    const options = ["yellow-submarine"] as const;
    for (let round = 0; round < 5; round++) {
      expect(cameoForReplay(round, 5, 4, options, ["yellow-submarine"])).toBeUndefined();
    }
    expect(cameoForReplay(0, 5, 4, options, [])).toBeUndefined();
  });
});
