/** Guard the landing slider against accidental scrolls and short drags. */
import { describe, expect, it } from "vitest";
import { chooseSwipeDirection, isCompleteSwipe } from "./SwipeToPlay";

describe("swipe to play", () => {
  it("leaves small movement available as a native tap", () => {
    expect(chooseSwipeDirection(2, -4)).toBe("waiting");
  });
  it("ignores vertical scrolls and leftward swipes", () => {
    expect(chooseSwipeDirection(10, 12)).toBe("cancelled");
    expect(chooseSwipeDirection(-21, 0)).toBe("cancelled");
    expect(chooseSwipeDirection(12, -11)).toBe("horizontal");
  });
  it("requires most of the available travel and a real swipe", () => {
    expect(isCompleteSwipe(71, 100)).toBe(false);
    expect(isCompleteSwipe(72, 100)).toBe(true);
    expect(isCompleteSwipe(9, 10)).toBe(false);
    expect(isCompleteSwipe(10, 0)).toBe(false);
  });
});
