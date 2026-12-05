/** Calibrate against a real known bearing without giving away the active game target. */
export function AimCalibration({
  bearing,
  onBearing,
  onCalibrate,
}: {
  bearing: number;
  onBearing: (degrees: number) => void;
  onCalibrate: () => void;
}): React.JSX.Element {
  return (
    <details className="aim-calibration">
      <summary>Calibrate direction</summary>
      <p className="muted">
        Point the physical top end of your phone in a direction you know. North is 0°, east 90°.
      </p>
      <label>
        Known bearing (degrees)
        <input
          type="number"
          min={0}
          max={359}
          value={bearing}
          onChange={(event) => {
            const degrees = event.target.valueAsNumber;
            if (Number.isFinite(degrees)) onBearing(Math.max(0, Math.min(359, degrees)));
          }}
        />
      </label>
      <button type="button" className="secondary" onClick={onCalibrate}>
        Set reference direction
      </button>
    </details>
  );
}
