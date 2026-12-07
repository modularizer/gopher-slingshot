/** Verify permission help never suggests controls for the wrong device, browser or failure. */
import { describe, expect, it } from "vitest";
import {
  cameraPermissionIssue,
  permissionRecovery,
  type Capability,
} from "./devicePermissionRecovery";

const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15";
const safari = " Mobile/15E148 Safari/604.1";
const android = "Mozilla/5.0 (Linux; Android 14) Chrome/140.0 Mobile";
const help = (ua: string, key: Capability = "location", installed = false) =>
  permissionRecovery(key, "denied", { ua, mobile: true, installed }).steps.join(" ");

describe("targeted permission recovery", () => {
  it.each([
    ["CriOS/140", "Chrome"],
    ["FxiOS/140", "Firefox"],
    ["EdgiOS/140", "Edge"],
  ])("shows the %s iPhone permission only", (token, brand) => {
    const steps = help(`${iphone} ${token}${safari}`);
    expect(steps).toContain(`Location Services → ${brand}`);
    expect(steps).not.toMatch(/Safari|Camera|Motion|Android/);
  });

  it("uses the aA menu only for older Safari, not Home Screen apps", () => {
    const ua = `${iphone} Version/18.5${safari}`;
    expect(help(ua)).toContain("Page Menu → Website Settings");
    expect(help(ua.replace("18_5", "17_7"))).toContain("aA → Website Settings");
    expect(help(ua, "location", true)).toContain("Gopher Slingshot");
    expect(help(ua, "location", true)).not.toContain("Website Settings");
    expect(help(ua, "camera")).not.toContain("Location Services");
    expect(help(ua, "motion")).not.toContain("Website Settings");
  });

  it.each([
    [`${iphone} GSA/447${safari}`, "the Google app"],
    [`${iphone}${safari} Instagram 280.0`, "Instagram"],
    [`${android} [FB_IAB/MESSENGER;FBAV/1]`, "Messenger"],
  ])("preserves the link for embedded routes instead of claiming menus", (ua, name) => {
    const recovery = permissionRecovery("location", "denied", { ua, mobile: true });
    expect(recovery.copyRoom).toBe(true);
    expect(recovery.steps.join(" ")).toContain("inside " + name);
    expect(recovery.steps.join(" ")).not.toMatch(/Site controls|Website Settings/);
  });

  it("distinguishes Chrome and Samsung and never asks for Android motion in app permissions", () => {
    expect(help(android)).toContain("Permissions → Location → Allow");
    expect(help(android + " SamsungBrowser/28")).toContain("Sites and downloads");
    expect(help(android, "motion")).not.toContain("Android Settings");
  });

  it("doesn't tell people to change permissions for a missing fix or a busy camera", () => {
    const context = { ua: android, mobile: true };
    expect(permissionRecovery("location", "no-reading", context).steps.join(" ")).toContain(
      "near a window",
    );
    expect(permissionRecovery("location", "no-response", context).steps.join(" ")).toContain(
      "asks for location",
    );
    expect(permissionRecovery("camera", "busy", context).steps).toEqual([
      "Close any other app or tab using the camera, then retry.",
    ]);
    expect(cameraPermissionIssue(new DOMException("", "NotAllowedError"))).toBe("denied");
    expect(cameraPermissionIssue(new DOMException("", "NotFoundError"))).toBe("no-camera");
  });

  it("offers a copyable Chrome settings address only on desktop", () => {
    expect(
      permissionRecovery("location", "denied", { ua: "Chrome/140", mobile: false }).settingsAddress,
    ).toBe("chrome://settings/content/location");
    expect(
      permissionRecovery("location", "denied", { ua: android, mobile: true }).settingsAddress,
    ).toBeUndefined();
  });
});
