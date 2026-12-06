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

  it("cancels the native watch on timeout so the next user tap starts a clean request", async () => {
    vi.useFakeTimers();
    const watches = new Map<number, PositionCallback>();
    let watchId = 0;
    const clearWatch = vi.fn((id: number) => {
      watches.delete(id);
    });
    const watchPosition = vi.fn((read: PositionCallback) => {
      // Model a host that won't answer a second location request until the first is released.
      if (watches.size === 0) watches.set(++watchId, read);
      return watchId;
    });
    vi.stubGlobal("navigator", { geolocation: { clearWatch, watchPosition } });
    const failed = expect(readDeviceOrigin({ cancellable: true })).rejects.toThrow(
      "didn’t come through",
    );
    await vi.advanceTimersByTimeAsync(locationSetupTimeoutMs);
    await failed;
    expect(clearWatch).toHaveBeenCalledWith(1);

    const retry = readDeviceOrigin({ cancellable: true });
    watches.get(2)?.(position(45));
    await expect(retry).resolves.toMatchObject({ place: { point: { latitudeDeg: 45 } } });
    expect(clearWatch).toHaveBeenCalledWith(2);
    expect(watches.size).toBe(0);

    const controller = new AbortController();
    const leaving = expect(
      readDeviceOrigin({ cancellable: true, signal: controller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
    controller.abort();
    await leaving;
    expect(clearWatch).toHaveBeenCalledWith(3);
    expect(vi.getTimerCount()).toBe(0);
  });
});
