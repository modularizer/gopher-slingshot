/** Show controls and permissions independently of the shared room’s origin. */
import { describe, expect, it } from "vitest";
import { defaultAimControls } from "./lobbyAimControls";

describe("lobby aim controls", () => {
  it("defaults capable phones to motion regardless of game origin", () => {
    expect(defaultAimControls("iPhone", 5, true)).toBe("motion");
    expect(defaultAimControls("iPhone", 5, false)).toBe("drag");
    expect(defaultAimControls("Windows", 0, true)).toBe("drag");
  });
});
