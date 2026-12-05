/** Rules are locked for the match and override a player's local preference. */
import { describe, expect, it } from "vitest";
import {
  allowedCompassModes,
  compassCodeOf,
  compassRulesOf,
  normalizeRules,
  startingMode,
  defaultCompassCode,
  isCompassCode,
  defaultCompassMode,
  defaultCompassRules,
  effectiveCompassMode,
  isCompassMode,
  isCompassRules,
} from "./compassPolicy";
import { configureRoom, createRoom, startRoom } from "./room";

describe("compass rules", () => {
  it("allows the heading compass by default and holds a player's choice to what the host allows", () => {
    expect(defaultCompassRules).toEqual({ heading: true, map: false });
    expect(effectiveCompassMode(defaultCompassRules, "both")).toBe("heading");
    expect(defaultCompassMode).toBe("both");
    const all = { heading: true, map: true };
    expect(effectiveCompassMode(all, "both")).toBe("both");
    expect(effectiveCompassMode(all, "none")).toBe("none");
    const headingOnly = { heading: true, map: false };
    expect(effectiveCompassMode(headingOnly, "both")).toBe("heading");
    expect(effectiveCompassMode(headingOnly, "map")).toBe("none");
    const mapOnly = { heading: false, map: true };
    expect(effectiveCompassMode(mapOnly, "both")).toBe("map");
    expect(effectiveCompassMode(mapOnly, "heading")).toBe("none");
    expect(effectiveCompassMode({ heading: false, map: false }, "both")).toBe("none");
  });
  it("offers a player only the modes the rules leave open", () => {
    expect(allowedCompassModes({ heading: true, map: true })).toEqual([
      "none",
      "heading",
      "map",
      "both",
    ]);
    expect(allowedCompassModes({ heading: true, map: false })).toEqual(["none", "heading"]);
    expect(allowedCompassModes({ heading: false, map: false })).toEqual(["none"]);
  });
  it("rejects spoofed values", () => {
    expect(isCompassMode("spoofed")).toBe(false);
    expect(isCompassRules({ heading: "yes", map: true })).toBe(false);
    expect(isCompassRules({ heading: true })).toBe(false);
    expect(isCompassRules({ heading: false, map: true })).toBe(true);
  });
  it("lets the host set rules before play, not during it", () => {
    const room = createRoom("ABCDEFGHJ", "123456789012", "Host");
    expect(room.compassRules).toEqual({ heading: true, map: false });
    const rules = { heading: true, map: true };
    const configured = configureRoom(room, "world", "nyc", 3, true, 1, false, rules);
    expect(configured.compassRules).toEqual(rules);
    const active = startRoom(configured, 4);
    expect(configureRoom(active, "world", "nyc", 3, true, 1, false, defaultCompassRules)).toBe(
      active,
    );
  });
});

describe("compass codes", () => {
  it("writes every set of rules as a short segment and reads it back", () => {
    for (const rules of [
      { heading: false, map: false },
      { heading: true, map: false },
      { heading: true, map: true },
    ]) {
      expect(compassRulesOf(compassCodeOf(rules))).toEqual(rules);
    }
    // The map compass never comes without the heading one, whatever the code or the rules say.
    expect(compassRulesOf("mc")).toEqual({ heading: true, map: true });
    expect(normalizeRules({ heading: false, map: true })).toEqual({ heading: true, map: true });
    expect(compassCodeOf({ heading: false, map: true })).toBe("hmc");
    expect(startingMode("mc")).toBe("map");
    expect(startingMode("hmc")).toBe("both");
    expect(compassCodeOf(defaultCompassRules)).toBe(defaultCompassCode);
    expect([
      compassCodeOf({ heading: false, map: false }),
      compassCodeOf({ heading: true, map: true }),
    ]).toEqual(["nc", "hmc"]);
    expect(isCompassCode("hc")).toBe(true);
    expect(isCompassCode("xyz")).toBe(false);
  });
});
