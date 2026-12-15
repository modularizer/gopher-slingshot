/** A recap link validates shots and optional score snapshots, and refuses private positions. */
import {
  aimScoringRule,
  landingScoringRule,
  longRouteScoringRule,
  routeAimScoringRule,
} from "@gopher/engine";
import { describe, expect, it } from "vitest";
import type { ArchivedShot } from "./matchHistory";
import {
  cleanName,
  decodeRecap,
  encodeRecap,
  recapFromShots,
  recapPath,
  type Recap,
} from "./recapLink";

const shot = (round: number, extra: Partial<ArchivedShot> = {}): ArchivedShot => ({
  playerId: "me",
  round,
  originId: "photo-times-square",
  targetId: round % 2 ? "paris" : "mt-fuji",
  tolerance: 1,
  score: 0,
  launch: { launcherId: "grass", azimuthDeg: 91.5 + round, elevationDeg: 33.25, power: 0.7 },
  ...extra,
});
const five = [1, 2, 3, 4, 5].map((round) => shot(round));
const input = { name: "Jerry", tolerance: 1, rounds: 5, shots: five };

describe("recap links", () => {
  it("round-trips exactly through the address", () => {
    const recap = recapFromShots({ ...input, daily: { date: "2026-12-05", number: 2 } });
    expect(recap).toBeDefined();
    if (!recap) return;
    const link = new URL(recapPath("/", recap), "https://example.test");
    expect(link.pathname).toBe("/recap");
    expect(decodeRecap(link.searchParams)).toEqual(recap);
    expect(link.href.length).toBeLessThan(900);
  });

  it("preserves uncapped round scores, passed turns, and the distinct match total", () => {
    const rounds = [150_001, 0, 4, 0, 5];
    const recap = recapFromShots({
      ...input,
      officialTotal: 150_008,
      shots: [...five].reverse().map((entry) => ({
        ...entry,
        score: rounds[entry.round - 1] ?? 0,
        ...(entry.round === 2 && { launch: undefined }),
      })),
    });
    if (!recap) throw new Error("expected a recap");
    const params = new URLSearchParams(encodeRecap(recap));
    expect(decodeRecap(params)?.sharedScores).toEqual({ total: 150_008, rounds });
    for (const bad of ["", "1.2", "-1.0.0.0.0.0", "9007199254740992.0.0.0.0.0", "1e2.0.0.0.0.0"]) {
      params.set("p", bad);
      expect(decodeRecap(params)).toBeUndefined();
    }
    params.delete("p");
    expect(decodeRecap(params)?.sharedScores).toBeUndefined();
  });

  it("keeps a turn that passed without a shot", () => {
    const passed = five.map((s) => (s.round === 3 ? { ...s, launch: undefined } : s));
    const recap = recapFromShots({ ...input, shots: passed });
    const decoded = recap && decodeRecap(new URLSearchParams(encodeRecap(recap)));
    expect(decoded?.shots[2]).toEqual({ targetId: "paris", originId: "photo-times-square" });
    expect(decoded?.shots[1]?.launch?.launcherId).toBe("grass");
  });

  it("refuses to share a measured position, a custom place or an unfinished match", () => {
    const home = five.map((s) => (s.round === 2 ? { ...s, originId: "geo:gps:40.1:-75.2:0" } : s));
    expect(recapFromShots({ ...input, shots: home })).toBeUndefined();
    const custom = five.map((s) => (s.round === 1 ? { ...s, targetId: "cp:abc" } : s));
    expect(recapFromShots({ ...input, shots: custom })).toBeUndefined();
    expect(recapFromShots({ ...input, shots: five.slice(0, 4) })).toBeUndefined();
    expect(recapFromShots({ ...input, rounds: 4 })).toBeUndefined();
  });

  it("rejects anything malformed or out of range", () => {
    const recap = recapFromShots(input);
    if (!recap) throw new Error("expected a recap");
    const good = new URLSearchParams(encodeRecap(recap));
    const alter = (key: string, value: string | null): URLSearchParams => {
      const next = new URLSearchParams(good);
      if (value === null) next.delete(key);
      else next.set(key, value);
      return next;
    };
    const first = good.get("s")?.split("~")[0] ?? "";
    const bad = [
      alter("v", "6"),
      alter("t", "6"),
      alter("t", "x"),
      alter("k", "zz"),
      alter("s", ""),
      alter("s", first.replace("grass", "nuke")),
      alter("s", first.replace("0.7", "1.5")),
      alter("s", first.replace("33.25", "95")),
      alter("s", first.replace("paris", "nowhere")),
      alter("s", Array(11).fill(first).join("~")),
      alter("d", "2026-02-30"),
      alter("c", "5000"),
    ];
    for (const params of bad) expect(decodeRecap(params), params.toString()).toBeUndefined();
    expect(decodeRecap(good)).toEqual(recap);
  });

  it("keeps old links on version one and writes a new version for aim scoring", () => {
    const old = recapFromShots(input);
    const newRecap = recapFromShots({ ...input, scoringRule: aimScoringRule });
    if (!old || !newRecap) throw new Error("missing recap");
    const oldParams = new URLSearchParams(encodeRecap(old));
    const newParams = new URLSearchParams(encodeRecap(newRecap));
    expect(oldParams.get("v")).toBe("1");
    expect(newParams.get("v")).toBe("2");
    expect(decodeRecap(oldParams)?.scoringRule).toBeUndefined();
    expect(decodeRecap(newParams)?.scoringRule).toBe(aimScoringRule);
    const route = recapFromShots({ ...input, scoringRule: routeAimScoringRule });
    if (!route) throw new Error("missing route recap");
    const routeParams = new URLSearchParams(encodeRecap(route));
    expect(routeParams.get("v")).toBe("3");
    expect(decodeRecap(routeParams)?.scoringRule).toBe(routeAimScoringRule);
    const landing = recapFromShots({ ...input, scoringRule: landingScoringRule });
    if (!landing) throw new Error("missing landing recap");
    const landingParams = new URLSearchParams(encodeRecap(landing));
    expect(landingParams.get("v")).toBe("4");
    expect(decodeRecap(landingParams)?.scoringRule).toBe(landingScoringRule);
  });

  it("supports the long-route scoring version in shared links", () => {
    const bonus = recapFromShots({ ...input, scoringRule: longRouteScoringRule });
    if (!bonus) throw new Error("Could not construct long-route recap");
    const bonusParams = new URLSearchParams(encodeRecap(bonus));
    expect(bonusParams.get("v")).toBe("5");
    expect(decodeRecap(bonusParams)?.scoringRule).toBe(longRouteScoringRule);
  });

  it("cleans names to one short printable line", () => {
    expect(cleanName("  Jerry\n\tthe   Gopher  ")).toBe("Jerry the Gopher");
    expect(cleanName("")).toBe("A gopher");
    expect(Array.from(cleanName("x".repeat(80))).length).toBe(24);
  });

  it("carries only the claimed daily as a claim, never a score", () => {
    const recap: Recap | undefined = recapFromShots(input);
    expect(recap && encodeRecap(recap)).not.toMatch(/score/i);
  });
});
