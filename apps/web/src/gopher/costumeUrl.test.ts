/** URL encoding of the spotlighted character. */
import { describe, expect, it } from "vitest";
import { urlCostume, withCostume } from "./costumeUrl";

describe("costume URL parameter", () => {
  it("reads only known characters", () => {
    expect(urlCostume("?c=pilot")).toBe("pilot");
    expect(urlCostume("?c=nobody")).toBeUndefined();
    expect(urlCostume("")).toBeUndefined();
  });

  it("keeps other parameters when writing", () => {
    expect(withCostume("?watch=1", "ninja")).toBe("?watch=1&c=ninja");
    expect(withCostume("?c=pilot", "ninja")).toBe("?c=ninja");
  });
});
