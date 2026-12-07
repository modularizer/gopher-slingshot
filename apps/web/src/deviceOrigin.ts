/** One-shot, user-requested geolocation; a device fix is not a guarantee of precision. */
import { coordinateOrigin } from "./launchOrigins";
import type { Place } from "./locations";
import { rememberGuideHemisphere } from "./onboarding/guideHemisphere";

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

interface LocationRead {
  signal?: AbortSignal;
  cancellable?: boolean;
  standardAccuracy?: boolean;
}

const options: PositionOptions = { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 };

function canCancel(location: Geolocation, cancellable: boolean | undefined): boolean {
  return Boolean(cancellable) && typeof location.watchPosition === "function";
}

function startWatch(
  location: Geolocation,
  success: PositionCallback,
  failure: PositionErrorCallback,
  requestOptions: PositionOptions,
  isPending: () => boolean,
): number {
  const token = location.watchPosition(success, failure, requestOptions);
  if (!isPending()) location.clearWatch(token);
  return token;
}

export function readDeviceOrigin({
  signal,
  cancellable,
  standardAccuracy,
}: LocationRead = {}): Promise<MeasuredOrigin> {
  const requestOptions = standardAccuracy ? { ...options, enableHighAccuracy: false } : options;
  return new Promise((resolve, reject) => {
    const location = Reflect.get(navigator, "geolocation") as Geolocation | undefined;
    if (!location) {
      reject(new Error("This browser cannot read location. Enter coordinates instead."));
      return;
    }
    let pending = true;
    let watch: number | undefined;
    // The browser's acquisition timeout does not cover waiting for the permission prompt.
    const timer = setTimeout(() => {
      if (finish()) reject(new Error("Location didn’t come through. Try again."));
    }, locationSetupTimeoutMs);
    function finish(): boolean {
      if (!pending) return false;
      pending = false;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      if (watch !== undefined) location?.clearWatch(watch);
      return true;
    }
    function abort(): void {
      if (finish()) reject(new DOMException("Location request canceled.", "AbortError"));
    }
    if (signal?.aborted) {
      abort();
      return;
    }
    signal?.addEventListener("abort", abort, { once: true });
    const success: PositionCallback = ({ coords }) => {
      if (!finish()) return;
      const fix = measure(coords);
      if (!fix) {
        reject(new Error("The location reading was invalid."));
        return;
      }
      lastFix = fix;
      rememberGuideHemisphere(fix.place.point.latitudeDeg);
      resolve(fix);
    };
    const failure: PositionErrorCallback = (error) => {
      if (finish()) reject(unavailable(error));
    };
    try {
      if (canCancel(location, cancellable)) {
        // Still a one-shot read: release the native watch on the first callback, timeout,
        // or navigation so a retry does not reuse an outstanding request.
        watch = startWatch(location, success, failure, requestOptions, () => pending);
      } else location.getCurrentPosition(success, failure, requestOptions);
    } catch (error) {
      if (finish()) reject(error instanceof Error ? error : new Error("Location unavailable."));
    }
  });
}
