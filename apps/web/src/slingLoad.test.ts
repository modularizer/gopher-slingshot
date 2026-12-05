/** Loading directions are opposite; a pull never changes the aim vector. */
import { describe, expect, it } from "vitest";
import { firstMoveOrbit, loadFromDrag, pullLeavesDig, type Gesture } from "./useSlingGesture";

const grab: Gesture = {
  pointer: 1,
  x: 0,
  y: 0,
  power: 0,
  manual: { heading: 0, elevation: 20 },
  mode: "pull",
  digging: false,
  moved: false,
  pullOnly: false,
};

describe("manual sling loading", () => {
  it("loads an air shot only when dragging down from rest", () => {
    expect(loadFromDrag(0, 40, false)).toBe(26);
    expect(loadFromDrag(0, -40, false)).toBe(0);
  });
  it("loads a dig only when dragging up from rest", () => {
    expect(loadFromDrag(0, -40, true)).toBe(26);
    expect(loadFromDrag(0, 40, true)).toBe(0);
  });
  it("allows regrabbing, unloading, and never exceeds full stretch", () => {
    expect(loadFromDrag(26, -40, true)).toBe(52);
    expect(loadFromDrag(26, 40, true)).toBe(0);
    expect(loadFromDrag(95, -60, true)).toBe(100);
  });
});

describe("rider grab", () => {
  it("keeps a downward pull that starts with a few pixels of hand jitter", () => {
    expect(firstMoveOrbit(grab, 6, 1)).toBe(false);
    expect(firstMoveOrbit(grab, 8, 30)).toBe(false);
  });
  it("hands a clearly sideways stroke to the camera", () => {
    expect(firstMoveOrbit(grab, 30, 4)).toBe(true);
    expect(firstMoveOrbit({ ...grab, pullOnly: true }, 30, 4)).toBe(false);
  });
});

describe("pulling down always means launch", () => {
  const dig: Gesture = { ...grab, digging: true };
  it("leaves dig mode when the gopher is pulled down", () => {
    expect(pullLeavesDig(dig, 30)).toBe(true);
  });
  it("stays in dig mode for an upward pull or hand jitter", () => {
    expect(pullLeavesDig(dig, -30)).toBe(false);
    expect(pullLeavesDig(dig, 3)).toBe(false);
  });
  it("never applies to an air shot or a camera orbit", () => {
    expect(pullLeavesDig(grab, 30)).toBe(false);
    expect(pullLeavesDig({ ...dig, mode: "orbit" }, 30)).toBe(false);
  });
});
