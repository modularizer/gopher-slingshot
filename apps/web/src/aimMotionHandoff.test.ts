/** Selecting motion should not replace a loaded heading with the first noisy reading. */
import { describe, expect, it } from "vitest";
import { aimMotionHandoff } from "./aimMotionHandoff";

describe("in-round motion handoff", () => {
  it("keeps aim through the first readings and handles north crossing", () => {
    const handoff = aimMotionHandoff();
    expect(handoff({ heading: 359, elevation: 20 })).toBe(false);
    expect(handoff({ heading: 1, elevation: 21 })).toBe(false);
    expect(handoff({ heading: 3, elevation: 21 })).toBe(true);
    expect(handoff({ heading: 1, elevation: 21 })).toBe(true);
  });

  it("allows a deliberate pitch even without a turn", () => {
    const handoff = aimMotionHandoff();
    expect(handoff({ heading: 90, elevation: 0 })).toBe(false);
    expect(handoff({ heading: 90, elevation: -3 })).toBe(true);
  });
});
