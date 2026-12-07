/** Game and recap counts agree on horizontal shots, digs, and skipped turns. */
import { describe, expect, it } from "vitest";
import { shotKindSummary } from "./shotKindSummary";

describe("shotKindSummary", () => {
  it("counts both shot types without counting a passed turn", () => {
    expect(
      shotKindSummary([
        { launch: { elevationDeg: 30 } },
        { launch: { elevationDeg: 0 } },
        {},
        { launch: { elevationDeg: -0.1 } },
      ]),
    ).toBe("2 launches · 1 dig");
  });

  it("shows one of each with singular labels", () => {
    expect(
      shotKindSummary([{ launch: { elevationDeg: 1 } }, { launch: { elevationDeg: -1 } }]),
    ).toBe("1 launch · 1 dig");
  });

  it("shows zero for both when no shot was taken", () => {
    expect(shotKindSummary([{}, {}])).toBe("0 launches · 0 digs");
  });
});
