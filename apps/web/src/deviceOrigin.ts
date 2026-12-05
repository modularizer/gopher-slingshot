/** One-shot, user-requested geolocation; a device fix is not a guarantee of precision. */
import { coordinateOrigin } from "./launchOrigins";
import type { Place } from "./locations";

interface MeasuredOrigin {
  place: Place;
  accuracyMeters: number;
}

let lastFix: MeasuredOrigin | undefined;
export const knownDeviceOrigin = (): Place | undefined => lastFix?.place;

function unavailable(error: GeolocationPositionError): Error {
  if (error.code === 1)
    return new Error("Location permission denied. Pick a preset or enter coordinates instead.");
  if (error.code === 3) return new Error("No location fix yet. Try again or enter coordinates.");
  return new Error("Location unavailable. Pick a preset or enter coordinates instead.");
}

export function readDeviceOrigin(): Promise<MeasuredOrigin> {
  return new Promise((resolve, reject) => {
    const location = Reflect.get(navigator, "geolocation") as Geolocation | undefined;
    if (!location) {
      reject(new Error("This browser cannot read location. Enter coordinates instead."));
      return;
    }
    location.getCurrentPosition(
      ({ coords }) => {
        const place = coordinateOrigin("gps", {
          latitudeDeg: coords.latitude,
          longitudeDeg: coords.longitude,
          // Ellipsoid altitude from a phone is often noisy; use the terrain surface by default.
          heightMeters: 0,
        });
        if (!place) {
          reject(new Error("The location reading was invalid."));
          return;
        }
        lastFix = {
          place,
          accuracyMeters: Number.isFinite(coords.accuracy)
            ? Math.max(1, Math.round(coords.accuracy))
            : 0,
        };
        resolve(lastFix);
      },
      (error) => {
        reject(unavailable(error));
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  });
}
