/** One-shot, user-requested geolocation; a device fix is not a guarantee of precision. */
import { coordinateOrigin } from "./launchOrigins";
import type { Place } from "./locations";

interface MeasuredOrigin {
  place: Place;
  accuracyMeters: number;
}

let lastFix: MeasuredOrigin | undefined;
export const knownDeviceOrigin = (): Place | undefined => lastFix?.place;
export const locationSetupTimeoutMs = 15_000;

function unavailable(error: GeolocationPositionError): Error {
  if (error.code === 1)
    return new Error("Location permission denied. Pick a preset or enter coordinates instead.");
  if (error.code === 3) return new Error("No location fix yet. Try again or enter coordinates.");
  return new Error("Location unavailable. Pick a preset or enter coordinates instead.");
}

function measure(coords: GeolocationCoordinates): MeasuredOrigin | undefined {
  const place = coordinateOrigin("gps", {
    latitudeDeg: coords.latitude,
    longitudeDeg: coords.longitude,
    // Ellipsoid altitude from a phone is often noisy; use the terrain surface by default.
    heightMeters: 0,
  });
  if (!place) return;
  return {
    place,
    accuracyMeters: Number.isFinite(coords.accuracy) ? Math.max(1, Math.round(coords.accuracy)) : 0,
  };
}

export function readDeviceOrigin(): Promise<MeasuredOrigin> {
  return new Promise((resolve, reject) => {
    const location = Reflect.get(navigator, "geolocation") as Geolocation | undefined;
    if (!location) {
      reject(new Error("This browser cannot read location. Enter coordinates instead."));
      return;
    }
    let pending = true;
    // The browser's acquisition timeout does not cover waiting for the permission prompt.
    const timer = setTimeout(() => {
      if (finish()) reject(new Error("Location didn’t come through. Try again."));
    }, locationSetupTimeoutMs);
    function finish(): boolean {
      if (!pending) return false;
      pending = false;
      clearTimeout(timer);
      return true;
    }
    try {
      location.getCurrentPosition(
        ({ coords }) => {
          if (!finish()) return;
          const fix = measure(coords);
          if (!fix) {
            reject(new Error("The location reading was invalid."));
            return;
          }
          lastFix = fix;
          resolve(fix);
        },
        (error) => {
          if (finish()) reject(unavailable(error));
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
      );
    } catch (error) {
      if (finish()) reject(error instanceof Error ? error : new Error("Location unavailable."));
    }
  });
}
