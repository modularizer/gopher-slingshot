/** Remember only a coarse latitude band from an already-requested location fix. */
export type Hemisphere = "north" | "south";
const key = "gopher-guide-hemisphere-v1";

export function hemisphereAt(latitude: number): Hemisphere | undefined {
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || Math.abs(latitude) < 0.01) return;
  return latitude < 0 ? "south" : "north";
}

export function rememberGuideHemisphere(latitude: number): void {
  try {
    const hemisphere = hemisphereAt(latitude);
    if (Number.isFinite(latitude) && Math.abs(latitude) <= 5) {
      sessionStorage.setItem(key, latitude < 0 ? "equator-south" : "equator-north");
    } else if (hemisphere) sessionStorage.setItem(key, hemisphere);
    else sessionStorage.removeItem(key);
  } catch {
    // Without tab storage the viewer can still choose either example.
  }
}

export function guideLocationBand(): Hemisphere | "equator-north" | "equator-south" | undefined {
  try {
    const saved = sessionStorage.getItem(key);
    if (
      saved === "north" ||
      saved === "south" ||
      saved === "equator-north" ||
      saved === "equator-south"
    )
      return saved;
  } catch {
    // Location is not known when tab storage is unavailable.
  }
  return undefined;
}

export function guideHemisphere(): Hemisphere {
  const saved = guideLocationBand();
  return saved === "south" || saved === "equator-south" ? "south" : "north";
}
