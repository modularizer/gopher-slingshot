/** Cameos can alter the replay clock, but never the physical shot or normal replay. */
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { cinematicContactSeconds, createCinematicRoute } from "../../gopher/cinematicFlight";
import { APEX_GAG_EXTRA_SECONDS, airGagAnchor, airGagExtra, extendApex } from "./apexGagTiming";

const original = createCinematicRoute(new Vector3(0, 1, 0), {
  launcher: "planet",
  power: 0.92,
  elevation: 62,
  impact: "ground",
});

describe("in-scene apex dwell", () => {
  it("leaves ordinary flights untouched", () => {
    expect(extendApex(original, undefined)).toBe(original);
  });

  for (const cameo of ["burrow", "fizz"] as const) {
    it(`keeps physical contact and the resume frame intact for ${cameo}`, () => {
      const altered = extendApex(original, cameo);
      const start = original.playbackTime(original.apex);
      expect(altered.frame(start - 0.05)).toEqual(original.frame(start - 0.05));
      expect(altered.frame(start + 1.1)).toMatchObject({ hovering: true, time: original.apex });
      const resumed = altered.frame(start + APEX_GAG_EXTRA_SECONDS + 0.31);
      const authored = original.frame(start + 0.31);
      expect(resumed.hovering).toBe(authored.hovering);
      expect(resumed.time).toBeCloseTo(authored.time, 12);
      expect(resumed.hold).toBeCloseTo(authored.hold, 12);
      const impact = altered.playbackTime(cinematicContactSeconds);
      expect(impact - original.playbackTime(cinematicContactSeconds)).toBeCloseTo(
        APEX_GAG_EXTRA_SECONDS,
      );
      expect(altered.frame(impact).time).toBeCloseTo(cinematicContactSeconds);
      expect(altered.touchdown).toBe(original.touchdown);
    });
  }
});

it("holds Cloud Cup on ascent and safely returns to the exact shot trajectory", () => {
  const cameo = "cloud-cup";
  const anchor = airGagAnchor(original, cameo);
  const start = original.playbackTime(anchor);
  const altered = extendApex(original, cameo);
  expect(anchor).toBeGreaterThan(original.apex * 0.52);
  expect(anchor).toBeLessThan(original.apex);
  expect(altered.frame(start + 3.8)).toMatchObject({ time: anchor, hovering: true });
  expect(altered.frame(start + airGagExtra(cameo) + 0.5).time).toBeCloseTo(
    original.frame(start + 0.5).time,
    12,
  );
  expect(altered.touchdown).toBe(original.touchdown);
  expect(altered.altitude(anchor)).toBe(original.altitude(anchor));
});
