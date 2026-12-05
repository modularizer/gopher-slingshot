/**
 * The open calibration screen lives in the address as `cal=<step>` so a refresh or shared link
 * returns to it. Only the step is stored: never a location, bearing or sensor reading.
 */
export type CalibrationStep = "sensor" | "map";

const param = "cal";

export function isCalibrationStep(value: unknown): value is CalibrationStep {
  return value === "sensor" || value === "map";
}

/** The step named by the address, or undefined when calibration is not open. */
export function urlCalibrationStep(search: string = location.search): CalibrationStep | undefined {
  const value = new URLSearchParams(search).get(param);
  return isCalibrationStep(value) ? value : undefined;
}

/** `search` with the step set, or cleared when `step` is undefined; other parameters stay. */
export function withCalibrationStep(search: string, step: CalibrationStep | undefined): string {
  const params = new URLSearchParams(search);
  if (step) params.set(param, step);
  else params.delete(param);
  const text = params.toString();
  return text ? "?" + text : "";
}

export function writeUrlCalibrationStep(step: CalibrationStep | undefined): void {
  const search = withCalibrationStep(location.search, step);
  if (search !== location.search)
    history.replaceState(null, "", location.pathname + search + location.hash);
}
