/** Asset timing classification reports only coarse kinds, even for routes with private parameters. */
import { describe, expect, it } from "vitest";
import { resourceKind } from "./loadTelemetry";

describe("asset performance classification", () => {
  it("distinguishes resource loads while ignoring URLs in the timing key", () => {
    expect(resourceKind("https://example.test/launcher.glb?private=1", "fetch")).toBe("model");
    expect(resourceKind("https://example.test/launch-scenes/summit.webp", "img")).toBe("panorama");
    expect(resourceKind("https://example.test/jerry.mp4", "video")).toBe("video");
    expect(
      resourceKind("https://example.test/gps/?lat=44.06&lon=-121.31", "fetch"),
    ).toBeUndefined();
    expect(resourceKind("data:image/png,encoded", "img")).toBeUndefined();
    expect(
      resourceKind("https://tile.googleapis.com/v1/streetview/tiles/0/0/0?key=example", "img"),
    ).toBe("panorama");
  });
});
