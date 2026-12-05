/** Require an appreciable positional improvement before loading Google imagery. */
export function googleIsWorthSwitching(mapillary, google, radius = 50) {
  if (!Number.isFinite(google) || google < 0 || google > radius) return false;
  if (mapillary === null) return true;
  return google <= mapillary - 15 && google <= mapillary * 0.7;
}

export function arrivalSearchRadius(meters) {
  const distance = Number.isFinite(meters) ? Math.max(0, meters) : 0;
  return Math.ceil(Math.hypot(distance * Math.sin(Math.PI / 180), distance * 0.01));
}
