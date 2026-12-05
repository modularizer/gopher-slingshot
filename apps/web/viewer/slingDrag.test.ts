/** Check power scaling for a viewer pull, including taps, easing off, and full power. */
import { describe, expect, it } from "vitest";
import { dragPower } from "./slingDrag";

describe("direct sling pull", () => {
  it("does not fire on tap or pointer jitter", () => {
    expect(dragPower(0, 100)).toBe(0);
    expect(dragPower(8, 100)).toBe(0);
  });

  it("maps displacement to power, allowing the user to ease off again", () => {
    expect(dragPower(33, 100)).toBe(25);
    expect(dragPower(83, 100)).toBe(75);
    expect(dragPower(20, 100)).toBe(12);
    expect(dragPower(6, 100)).toBe(0);
  });

  it("clamps dragging beyond the viewport-sized range at full power", () => {
    expect(dragPower(120, 100)).toBe(100);
    expect(dragPower(800, 100)).toBe(100);
  });
});
