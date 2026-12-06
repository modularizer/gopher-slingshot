/** Check the explicit mode and hardware gates before asking for private device access. */
import { describe, expect, it } from "vitest";
import {
  cameraSetupWindow,
  mobileCameraDevice,
  needsLobbySetup,
  usesDeviceOrigin,
} from "./lobbyDevicePolicy";
import { calibrationWarmTiles } from "./lobbyLocationImagery";
import { readRoute } from "./roomRouting";

describe("lobby device gate", () => {
  it("only asks for location in me and each configurations", () => {
    expect(["me", "each", "cities", "custom-token", ""].map(usesDeviceOrigin)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });

  it("distinguishes phones and iPad desktop UA from touch-screen desktops", () => {
    expect(mobileCameraDevice("Android Mobile", 5)).toBe(true);
    expect(mobileCameraDevice("Macintosh Safari", 5)).toBe(true);
    expect(mobileCameraDevice("Windows NT Chrome", 5)).toBe(false);
    expect(mobileCameraDevice("iPhone", 0)).toBe(false);
  });

  it("blocks mobile play for onboarding or any pending required input", () => {
    expect(needsLobbySetup(true, true, true, false, false)).toBe(true);
    expect(needsLobbySetup(true, true, false, true, false)).toBe(true);
    expect(needsLobbySetup(true, true, false, false, true)).toBe(true);
    expect(needsLobbySetup(true, true, false, false, false)).toBe(false);
    expect(needsLobbySetup(false, true, true, true, true)).toBe(false);
    expect(needsLobbySetup(true, false, true, true, true)).toBe(false);
  });

  it("opens the camera after lobby setup or when returning to an own-origin aim", () => {
    expect(cameraSetupWindow(true, true, true, false)).toBe(false);
    expect(cameraSetupWindow(true, false, false, true)).toBe(false);
    expect(cameraSetupWindow(false, true, false, false)).toBe(false);
    expect(cameraSetupWindow(false, true, true, false)).toBe(true);
    expect(cameraSetupWindow(false, false, false, true)).toBe(true);
    expect(cameraSetupWindow(false, false, true, false)).toBe(false);
  });

  it("warms only a bounded viewport at the calibration zoom", () => {
    const urls = calibrationWarmTiles({ latitudeDeg: 44.05, longitudeDeg: -121.32 });
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.length).toBeLessThanOrEqual(9);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls.every((url) => url.includes("/tile/18/"))).toBe(true);
  });

  it("retains a fixed origin mode on a full controller QR address", () => {
    const token = "0123456789abcdef0123456789abcdef";
    const url = new URL("https://local.example/cities/world/3/WARM#controller=" + token);
    expect(readRoute(url, "/", () => "ROOM")).toEqual({
      screen: "controller",
      code: "WARM",
      token,
      originSet: "cities",
    });
  });
});
