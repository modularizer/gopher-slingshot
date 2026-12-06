/** Remember only which hemisphere an already-requested location fix landed in. */
export type Hemisphere = "north" | "south";
const key = "gopher-guide-hemisphere-v1";

export function hemisphereAt(latitude: number): Hemisphere | undefined {
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || Math.abs(latitude) < 0.01) return;
  return latitude < 0 ? "south" : "north";
}

export function rememberGuideHemisphere(latitude: number): void {
  try {
    const hemisphere = hemisphereAt(latitude);
    if (hemisphere) sessionStorage.setItem(key, hemisphere);
    else sessionStorage.removeItem(key);
  } catch {
    // Without tab storage the viewer can still choose either example.
  }
}

export function guideHemisphere(): Hemisphere {
  try {
    return sessionStorage.getItem(key) === "south" ? "south" : "north";
  } catch {
    return "north";
  }
}
