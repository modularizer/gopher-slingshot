/** Very slow or metered profiles never opt into speculative round assets or detailed costumes. */
import { describe, expect, it } from "vitest";
import { backgroundAssetPolicy } from "./backgroundAssetPolicy";

describe("background asset policy", () => {
  it.each(["2g", "slow-2g"])("skips speculative assets on %s", (effectiveType) => {
    expect(backgroundAssetPolicy({ effectiveType })).toBe("off");
  });

  it("uses the first round only on 3g", () => {
    expect(backgroundAssetPolicy({ effectiveType: "3g" })).toBe("first-round");
  });

  it("respects data saver regardless of speed", () => {
    expect(backgroundAssetPolicy({ saveData: true, effectiveType: "4g" })).toBe("off");
    expect(backgroundAssetPolicy({ effectiveType: "4g" })).toBe("full");
  });
});
