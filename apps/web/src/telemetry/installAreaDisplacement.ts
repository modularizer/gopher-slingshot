/** Keep the secret telemetry offset local and independent of displayed launch points. */
const storageKey = "gopher-private-install-area-offset-v1";
const componentMax = 2 ** 32;
const radians = Math.PI / 180;
const metersPerMile = 1609.344;

type Displacement = [bearing: number, range: number];

function decodeDisplacement(stored: string): Displacement | undefined {
  if (!/^[0-9]{1,10}:[0-9]{1,10}$/u.test(stored)) return undefined;
  const [bearing = componentMax, range = componentMax] = stored.split(":").map(Number);
  return bearing < componentMax && range < componentMax ? [bearing, range] : undefined;
}

function displacement(): Displacement | undefined {
  try {
    const storage = globalThis.localStorage;
    const stored = storage.getItem(storageKey);
    if (stored !== null) return decodeDisplacement(stored);

    const samples = crypto.getRandomValues(new Uint32Array(2));
    const bearing = samples[0] ?? 0;
    const range = samples[1] ?? 0;
    const serialized = `${bearing.toString()}:${range.toString()}`;
    storage.setItem(storageKey, serialized);
    return storage.getItem(storageKey) === serialized ? [bearing, range] : undefined;
  } catch {
    // Never reroll on every page when the browser cannot remember the offset.
    return undefined;
  }
}

/** Shift the measured fix before local lookup; neither fix is part of the report. */
export function displacedInstallReading(
  latitude: number,
  longitude: number,
  accuracy: number,
): [latitude: number, longitude: number, accuracy: number] | undefined {
  const samples = displacement();
  if (!samples) return undefined;
  const heading = (2 * Math.PI * samples[0]) / componentMax;
  // Sample by area within an annulus. The extra mile keeps even the shortest
  // ellipsoidal distance above 20 miles at every latitude.
  const miles = Math.sqrt(21 ** 2 + (samples[1] / componentMax) * (80 ** 2 - 21 ** 2));
  const arc = (miles * metersPerMile) / 6_371_008.8;
  const lat = latitude * radians;
  const lon = longitude * radians;
  const sinLat = Math.sin(lat) * Math.cos(arc) + Math.cos(lat) * Math.sin(arc) * Math.cos(heading);
  const nextLat = Math.asin(Math.max(-1, Math.min(1, sinLat)));
  const nextLon =
    lon +
    Math.atan2(
      Math.sin(heading) * Math.sin(arc) * Math.cos(lat),
      Math.cos(arc) - Math.sin(lat) * Math.sin(nextLat),
    );
  return [nextLat / radians, ((((nextLon / radians + 180) % 360) + 360) % 360) - 180, accuracy];
}
