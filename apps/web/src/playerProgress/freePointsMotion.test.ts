/** The crank and cone reveal share one editorial clock. */
import { describe, expect, it } from "vitest";
import {
  attendantFrame,
  coneDepartures,
  coneFinish,
  coneFrame,
  freePointsEnd,
} from "./freePointsMotion";

describe("free points choreography", () => {
  it("turns the physical crank before the prizes depart", () => {
    expect(attendantFrame(0).reach).toBe(0);
    expect(attendantFrame(0.7).reach).toBeGreaterThan(0.85);
    expect(attendantFrame(coneDepartures[0]).crank).toBeCloseTo(2 * Math.PI);
  });
  it("keeps every cone hidden until departure and lands it at its assigned slot", () => {
    const ends = [1.42, 0.98, 0.54];
    for (const [index, departure] of coneDepartures.entries()) {
      const end = ends[index] ?? 0;
      expect(coneFrame(departure - 0.1, departure, end).visible).toBe(false);
      const rested = coneFrame(departure + coneFinish + 0.01, departure, end);
      expect(rested).toMatchObject({ visible: true, landed: true });
      expect(rested.x).toBeCloseTo(end);
      expect(rested.y).toBeCloseTo(0.02);
    }
    expect(attendantFrame(freePointsEnd).cheer).toBeGreaterThan(0);
  });
});
