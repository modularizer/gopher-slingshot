/** Check that the preview prefers a useful fast detail load over a long cold download. */
import { describe, expect, it } from "vitest";
import { shouldDeferWardrobeDetail } from "./wardrobeLoadPolicy";

describe("staged wardrobe transfer budget", () => {
  it("allows detail on fast connections and cached previews", () => {
    expect(shouldDeferWardrobeDetail(500, 500_000, 170)).toBe(false);
    expect(shouldDeferWardrobeDetail(80, 0, 0)).toBe(false);
  });
  it("stays lightweight if the projected download or the preview itself is slow", () => {
    expect(shouldDeferWardrobeDetail(3_200, 500_000, 2_600)).toBe(true);
    expect(shouldDeferWardrobeDetail(5_000, 0, 0)).toBe(true);
  });
});
