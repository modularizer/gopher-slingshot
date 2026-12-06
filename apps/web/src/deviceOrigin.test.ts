/** A missing native geolocation callback must not trap the setup screen. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { knownDeviceOrigin, locationSetupTimeoutMs, readDeviceOrigin } from "./deviceOrigin";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function position(latitude: number): GeolocationPosition {
  return {
    coords: {
      latitude,
      longitude: -121,
      accuracy: 9,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    },
    timestamp: 0,
    toJSON: () => ({}),
  } as GeolocationPosition;
}

describe("device location setup", () => {
  it("times out when the prompt disappears and ignores any stale callback after a retry", async () => {
    vi.useFakeTimers();
    const requests: PositionCallback[] = [];
    const geolocation = {
      getCurrentPosition: (success: PositionCallback) => requests.push(success),
    };
    vi.stubGlobal("navigator", { geolocation });

    const stalled = readDeviceOrigin();
    const failure = expect(stalled).rejects.toThrow("Location didn’t come through");
    await vi.advanceTimersByTimeAsync(locationSetupTimeoutMs);
    await failure;
    const retry = readDeviceOrigin();
    requests[1]?.(position(44));
    await expect(retry).resolves.toMatchObject({ place: { point: { latitudeDeg: 44 } } });
    requests[0]?.(position(37));
    expect(knownDeviceOrigin()?.point.latitudeDeg).toBe(44);
    expect(vi.getTimerCount()).toBe(0);
  });
});
