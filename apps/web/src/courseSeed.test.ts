/** Course seeds read and write as hex in an address. */
import { describe, expect, it } from "vitest";
import { formatSeed, parseSeed } from "./courseSeed";

describe("course seed hex", () => {
  it("writes eight lower-case digits and reads them back", () => {
    expect(formatSeed(0)).toBe("00000000");
    expect(formatSeed(0xdeadbeef)).toBe("deadbeef");
    expect(formatSeed(-1)).toBe("ffffffff");
    for (const seed of [0, 1, 255, 0x1a2b3c4d, 0xffffffff]) {
      expect(parseSeed(formatSeed(seed))).toBe(seed);
    }
  });

  it("accepts short and upper-case hex and nothing else", () => {
    expect(parseSeed("FF")).toBe(255);
    expect(parseSeed("1")).toBe(1);
    for (const bad of ["", "g1", "0x10", "123456789", " 12", "1.5", "-1", null, undefined]) {
      expect(parseSeed(bad), String(bad)).toBeUndefined();
    }
  });
});
