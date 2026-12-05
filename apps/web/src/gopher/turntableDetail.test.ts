/** Spotlight priorities wrap the roster; idle frames wake at the next real blink. */
import { describe, expect, it } from "vitest";
import { compactSeatRadius, turntableDetailWindow } from "./turntableMotion";
import { nextTurntableBlinkMs, turntableBlink } from "./turntableReactions";

describe("wardrobe detail", () => {
  it("only keeps the spotlight and nearby seats, in loading order", () => {
    expect(turntableDetailWindow(0, 20, compactSeatRadius)).toEqual([0, 1, 19, 2, 18]);
    expect(turntableDetailWindow(19, 20, 3)).toEqual([19, 0, 18, 1, 17, 2, 16]);
    expect(turntableDetailWindow(0, 3, 2)).toEqual([0, 1, 2]);
  });

  it("wakes exactly when the next periodic blink is due", () => {
    for (let index = 0; index < 20; index++) {
      const elapsed = 1.34;
      const wait = nextTurntableBlinkMs(index, elapsed);
      expect(wait).toBeGreaterThan(0);
      const blink = turntableBlink(index, elapsed + wait / 1000 + 0.005);
      expect(blink).toBeDefined();
      expect(blink).toBeLessThan(0.03);
    }
  });
});
