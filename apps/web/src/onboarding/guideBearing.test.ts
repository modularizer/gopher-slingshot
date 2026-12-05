/** Keep the illustrated starting headings and the flat-map comparison honest. */
import { describe, expect, it } from "vitest";
import { mapBearingDegrees } from "../bearing";
import { exampleHeading } from "./guideBearing";

describe("the onboarding globe example", () => {
  it.each([
    [false, 68, 292],
    [true, 112, 248],
  ])("gives the correct eastbound and westbound headings (south=%s)", (south, east, west) => {
    expect(exampleHeading(south)).toBe(east);
    expect(exampleHeading(south, true)).toBe(west);
  });

  it("keeps the flat-map bearing at due east or west", () => {
    const a = { latitudeDeg: 45, longitudeDeg: -120, heightMeters: 0 };
    const b = { latitudeDeg: 45, longitudeDeg: -60, heightMeters: 0 };
    expect(mapBearingDegrees(a, b)).toBe(90);
    expect(mapBearingDegrees(b, a)).toBe(270);
  });
});
