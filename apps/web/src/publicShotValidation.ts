/** Accept only numeric values in a public projection received from a peer. */
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const bounded = (value: unknown, max: number): boolean => finite(value) && Math.abs(value) <= max;

function validLocation(value: unknown): boolean {
  return (
    value === null ||
    (record(value) &&
      bounded(value.latitudeDeg, 90) &&
      bounded(value.longitudeDeg, 180) &&
      bounded(value.heightMeters, 10_000))
  );
}

function validMiss(value: unknown): boolean {
  return (
    value === undefined ||
    (record(value) &&
      finite(value.percent) &&
      value.percent >= 0 &&
      (value.bearingDeg === undefined ||
        (bounded(value.bearingDeg, 360) && Number(value.bearingDeg) >= 0)))
  );
}

export function validPublicShot(value: unknown): boolean {
  if (value === undefined) return true;
  return (
    record(value) &&
    typeof value.originName === "string" &&
    value.originName.length <= 140 &&
    validLocation(value.landing) &&
    validMiss(value.miss)
  );
}
