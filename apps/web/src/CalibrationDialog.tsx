/**
 * Compass calibration: first the phone's own magnetometer (figure-eight), then correction against
 * the real world with a few landmarks seen on a satellite map (see {@link LandmarkWizard}).
 */
import { useEffect, useRef, useState } from "react";
import type { AimCalibrator } from "./aimCalibrator";
import { Readout } from "./CalibrationReadout";
import { LandmarkWizard } from "./CalibrationWizard";
import { useAutoLocation } from "./calibrationSession";
import {
  urlCalibrationStep,
  writeUrlCalibrationStep,
  type CalibrationStep,
} from "./calibrationUrl";
import "./calibrationDialog.css";

type Step = CalibrationStep;
const steps: readonly { id: Step; label: string }[] = [
  { id: "sensor", label: "1 · Sensor" },
  { id: "map", label: "2 · Landmarks" },
];

function SensorStep({ calibrator }: { calibrator: AimCalibrator }): React.JSX.Element {
  return (
    <>
      <svg
        className="calibration-figure-eight"
        viewBox="0 0 200 100"
        role="img"
        aria-label="Sweep the phone through a figure eight"
      >
        <path
          id="figure-eight-path"
          d="M100 50C130 10 190 10 190 50S130 90 100 50 70 10 10 50s60 40 90 0z"
          fill="none"
          stroke="#d9e8c4"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray="1 9"
        />
        <g className="calibration-phone" fill="#ffd36c">
          <rect x="-5" y="-9" width="10" height="18" rx="2.5" />
          <animateMotion dur="4s" repeatCount="indefinite" rotate="auto">
            <mpath href="#figure-eight-path" />
          </animateMotion>
        </g>
      </svg>
      <Readout calibrator={calibrator} />
    </>
  );
}

/** Opens itself modally on mount; mount it only while calibrating so no sensor polling idles. */
export function CalibrationDialog({
  calibrator,
  onClose,
}: {
  calibrator: AimCalibrator;
  onClose: () => void;
}): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<Step>(() => urlCalibrationStep() ?? "sensor");
  // Ask for the phone's location the moment calibration opens, not when a button is pressed.
  const where = useAutoLocation();
  // The open step is kept in the address; closing the screen removes it.
  useEffect(() => {
    writeUrlCalibrationStep(step);
  }, [step]);
  useEffect(
    () => () => {
      writeUrlCalibrationStep(undefined);
    },
    [],
  );
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="calibration-dialog"
      aria-label="Calibrate compass"
      onClose={onClose}
    >
      <button
        type="button"
        className="secondary calibration-close"
        aria-label="Close calibration"
        onClick={() => dialog.current?.close()}
      >
        ×
      </button>
      <h2>Calibrate compass</h2>
      <div role="tablist" className="calibration-steps">
        {steps.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={step === id}
            onClick={() => {
              setStep(id);
            }}
          >
            {step === id && "✓ "}
            {label}
          </button>
        ))}
      </div>
      {step === "sensor" && <SensorStep calibrator={calibrator} />}
      {/* Kept mounted so switching tabs never loses the spot or landmarks already set. */}
      <div hidden={step !== "map"}>
        <LandmarkWizard
          calibrator={calibrator}
          where={where}
          onFinish={() => {
            dialog.current?.close();
          }}
        />
      </div>
    </dialog>
  );
}
