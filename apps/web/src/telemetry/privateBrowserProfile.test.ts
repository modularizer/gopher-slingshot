/** Reduced browser strings should not masquerade as older device versions. */
import { describe, expect, it } from "vitest";
import { privateBrowserProfile } from "./privateBrowserProfile";

describe("coarse browser and device profile", () => {
  it("records current Safari without reporting the deliberately frozen iOS 18.6 version", () => {
    expect(
      privateBrowserProfile(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1",
        5,
      ),
    ).toEqual({ browser: "Safari", browserMajor: 26, deviceType: "mobile", os: "iOS", osMajor: 0 });
  });
  it("does not mistake reduced Android Chrome for Android 10 hardware", () => {
    expect(
      privateBrowserProfile(
        "Mozilla/5.0 (Linux; Android 10; K) Chrome/139.0.0.0 Mobile Safari/537.36",
        5,
      ),
    ).toEqual({
      browser: "Chromium",
      browserMajor: 139,
      deviceType: "mobile",
      os: "Android",
      osMajor: 0,
    });
  });
  it("recognizes iPad desktop-mode as a tablet without claiming a version", () => {
    expect(
      privateBrowserProfile(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.3 Safari/605.1.15",
        5,
      ),
    ).toEqual({ browser: "Safari", browserMajor: 18, deviceType: "tablet", os: "iOS", osMajor: 0 });
  });
});
