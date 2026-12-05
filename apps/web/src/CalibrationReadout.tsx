/** Live raw sensor numbers shown while calibrating, so a wobbling or dead sensor is obvious. */
import type { AimCalibrator } from "./aimCalibrator";
import { useLiveReading } from "./calibrationSession";

export function Readout({ calibrator }: { calibrator: AimCalibrator }): React.JSX.Element {
  const reading = useLiveReading(calibrator, true);
  if (!reading) {
    return (
      <output className="calibration-readout">No motion reading yet. Turn on phone aiming.</output>
    );
  }
  return (
    <output className="calibration-readout">
      Top edge {Math.round(reading.heading).toString()}° /{" "}
      {Math.round(reading.elevation).toString()}°
      {reading.camera &&
        ` · camera ${Math.round(reading.camera.heading).toString()}° / ${Math.round(reading.camera.elevation).toString()}°`}
    </output>
  );
}
