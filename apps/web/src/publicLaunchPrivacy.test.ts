/** Public masks never disclose the raw coordinate or use it to choose the unrelated city. */
import { surfaceDistanceMeters } from "@gopher/engine";
import { afterEach, expect, it, vi } from "vitest";
import {
  maskedPublicRoom,
  maskPublicMatchCode,
  maxMaskDistanceMeters,
  nearbyLaunchPoint,
  publicLaunchOrigin,
} from "./publicLaunchPrivacy";

afterEach(() => vi.unstubAllGlobals());

it("wraps the date line and keeps nearby masks within twenty miles with no real height", () => {
  const origin = { latitudeDeg: 43.5, longitudeDeg: 179.99, heightMeters: 110 };
  for (const direction of [0, 0.125, 0.25, 0.625, 0.75, 0.999]) {
    const moved = nearbyLaunchPoint(origin, direction, 0.9999);
    expect(moved.longitudeDeg).toBeGreaterThanOrEqual(-180);
    expect(moved.longitudeDeg).toBeLessThanOrEqual(180);
    expect(moved.heightMeters).toBe(0);
    expect(surfaceDistanceMeters(moved, origin)).toBeLessThanOrEqual(maxMaskDistanceMeters);
    expect(surfaceDistanceMeters(moved, origin)).toBeGreaterThan(18_000);
  }
});

it("reuses an offset instead of supplying independent samples and does not publish a GPS ID", () => {
  vi.stubGlobal("localStorage", new MapStorage());
  const privateLocation = "geo:gps:43.12340:-121.20000:119.0";
  const first = publicLaunchOrigin(privateLocation, "nearby");
  const again = publicLaunchOrigin(privateLocation, "nearby");
  expect(first?.id).toMatch(/^geo:virtual:/);
  expect(first?.id).not.toBe(privateLocation);
  expect(again?.id).toBe(first?.id);
});

it("chooses the same stand-in city regardless of the real GPS and recognizes the handoff", () => {
  const city = publicLaunchOrigin("geo:gps:40.00000:-123.00000:0.0", "different-city");
  expect(city?.id).toBe("sf");
  expect(city?.name).toBe("San Francisco");
  expect(publicLaunchOrigin("geo:gps:41.00000:-70.00000:100.0", "different-city")).toEqual(city);
  expect(maskedPublicRoom(maskPublicMatchCode("AB92"))).toBe(true);
  expect(maskedPublicRoom("PUBLIC-2-4-00CDF002")).toBe(true);
  expect(maskedPublicRoom("FRIENDS")).toBe(false);
});

class MapStorage {
  readonly values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

it("uses the same public dot across one thousand noisy readings and after traveling away", async () => {
  vi.stubGlobal("localStorage", new MapStorage());
  const encode = (latitude: number, longitude: number) =>
    `geo:gps:${latitude.toFixed(5)}:${longitude.toFixed(5)}:100.0`;
  const first = publicLaunchOrigin(encode(43.50001, -121.32555), "nearby");
  expect(first).toBeDefined();
  const received = new Set<string | undefined>();
  for (let i = 0; i < 1000; i++) {
    // Cross a cell edge repeatedly to model stationary GPS jitter.
    const latitude = 43.5 + ((i % 12) - 6) * 0.000025;
    received.add(publicLaunchOrigin(encode(latitude, -121.32555), "nearby")?.id);
  }
  expect(received).toEqual(new Set([first?.id]));
  expect(publicLaunchOrigin(encode(44.11001, -120.1), "nearby")?.id).not.toBe(first?.id);
  vi.resetModules();
  const reloaded = await import("./publicLaunchPrivacy");
  expect(reloaded.publicLaunchOrigin(encode(43.50001, -121.32555), "nearby")?.id).toBe(first?.id);
});

it("places distinct GPS fixes in the same coarse cell on the same dot", () => {
  vi.stubGlobal("localStorage", new MapStorage());
  const west = publicLaunchOrigin("geo:gps:28.34000:-81.45600:0.0", "nearby");
  const east = publicLaunchOrigin("geo:gps:28.36000:-81.43000:0.0", "nearby");
  expect(west?.id).toBe(east?.id);
});
