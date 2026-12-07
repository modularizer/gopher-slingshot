/** Browser permissions on iPhone are not always Safari website settings. */
import { describe, expect, it } from "vitest";
import { locationPermissionHelp } from "./locationPermissionHelp";

describe("location permission recovery", () => {
  const ios = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15";
  const tail = " Mobile/15E148 Safari/604.1";

  it.each([
    ["CriOS/140.0", "Chrome"],
    ["FxiOS/140.0", "Firefox"],
    ["EdgiOS/140.0", "Edge"],
  ])("uses iPhone system settings for %s", (token, brand) => {
    const help = locationPermissionHelp(`${ios} ${token}${tail}`, true);
    expect(help).toContain(`Location Services → ${brand}`);
    expect(help).not.toContain("Safari");
  });

  it("distinguishes Safari, standalone apps, and unidentified iOS in-app browsers", () => {
    const safari = `${ios} Version/18.5${tail}`;
    expect(locationPermissionHelp(safari, true)).toContain("Website Settings");
    expect(locationPermissionHelp(safari, true, true)).toContain("Gopher Slingshot");
    expect(locationPermissionHelp(ios, true)).toContain("your browser");
  });

  it("takes the Google Search app out of its in-app browser, not to Safari settings", () => {
    const help = locationPermissionHelp(`${ios} GSA/447.9.1016606130${tail}`, true);
    expect(help).toContain("Share → Open in your browser");
    expect(help).toContain("this room link");
    expect(help).not.toContain("Website Settings");
  });

  it.each([
    ["Mozilla/5.0 (Linux; Android 14; wv) Chrome/140.0 [FB_IAB/MESSENGER;FBAV/1]", "Messenger"],
    [`${ios}${tail} Instagram 280.0`, "Instagram"],
    ["Mozilla/5.0 (Linux; Android 14; wv) Chrome/140.0", "an in-app browser"],
    ["Mozilla/5.0 (Linux; Android 14) Chrome/140.0 GSA/16.0", "the Google app"],
  ])("does not send embedded browsers to regular Chrome or Safari settings", (ua, name) => {
    const help = locationPermissionHelp(ua, true);
    expect(help).toContain("inside " + name);
    expect(help).not.toContain("Site controls");
    expect(help).not.toContain("Website Settings");
  });

  it("uses Chrome’s Android site permission path", () => {
    expect(
      locationPermissionHelp("Mozilla/5.0 (Linux; Android 14) Chrome/140.0 Mobile", true),
    ).toContain("Site controls → Permissions → Location");
  });
});
