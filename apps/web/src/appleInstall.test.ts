/** Don't show iPhone instructions on a desktop or in the installed game. */
import { expect, it } from "vitest";
import { appleInstallHelp } from "./appleInstall";

it("differentiates Google app, iPhone browsers, iPad desktop mode and installed devices", () => {
  const iphone = "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15";
  expect(appleInstallHelp(iphone + " GSA/390.0", 5, false)).toEqual({
    device: "iPhone",
    googleApp: true,
  });
  expect(appleInstallHelp(iphone + " CriOS/143.0", 5, false)?.googleApp).toBe(false);
  expect(appleInstallHelp("Mozilla/5.0 (Macintosh)", 5, false)?.device).toBe("iPad");
  expect(appleInstallHelp("Mozilla/5.0 (Macintosh)", 0, false)).toBeUndefined();
  expect(appleInstallHelp(iphone, 5, true)).toBeUndefined();
  expect(appleInstallHelp("Mozilla/5.0 (Android)", 5, false)).toBeUndefined();
});
