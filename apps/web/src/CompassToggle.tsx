/** The compass button opens a small menu: none, heading, map or both. */
import { useEffect, useRef, useState } from "react";
import type { AimCalibrator } from "./aimCalibrator";
import { CalibrationDialog } from "./CalibrationDialog";
import { urlCalibrationStep } from "./calibrationUrl";
import { CompassExplainer } from "./CompassExplainer";
import {
  allowedCompassModes,
  compassModes,
  defaultCompassMode,
  isCompassMode,
  type CompassMode,
  type CompassRules,
} from "./compassPolicy";

const key = "gopher-ground-compass-mode";
let roomStart: CompassMode = defaultCompassMode;

/** The mode a room starts players on until they choose their own (`mc` addresses start on map). */
export function setRoomStartingMode(mode: CompassMode): void {
  roomStart = mode;
}
const legacyKey = "gopher-ground-compass";

function storedMode(): CompassMode {
  try {
    const saved = localStorage.getItem(key);
    if (isCompassMode(saved)) return saved;
    // The old on/off switch: hidden meant none, anything else the full compass.
    return localStorage.getItem(legacyKey) === "hidden" ? "none" : roomStart;
  } catch {
    return roomStart;
  }
}

export function useCompassPreference() {
  const [preferred, setPreferred] = useState(storedMode);
  function choose(next: CompassMode): void {
    setPreferred(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      /* Gameplay still works without persistence. */
    }
  }
  return { preferred, choose };
}

function MenuAction({
  label,
  dialog = false,
  onPick,
}: {
  label: string;
  dialog?: boolean;
  onPick: () => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="menuitem"
      className="ground-compass-info"
      aria-haspopup={dialog ? "dialog" : undefined}
      onClick={onPick}
    >
      {label}
    </button>
  );
}

interface OptionsProps {
  mode: CompassMode;
  allowed: readonly CompassMode[];
  phone: { on: boolean; toggle: () => void } | undefined;
  hasCalibrator: boolean;
  onChoose: (mode: CompassMode) => void;
  onCalibrate: () => void;
  onAdjust: (() => void) | undefined;
  onLesson: () => void;
  onClose: () => void;
}

function MenuOptions(props: OptionsProps): React.JSX.Element {
  const { mode, allowed, onClose } = props;
  const then = (action: (() => void) | undefined) => () => {
    onClose();
    action?.();
  };
  return (
    <div className="ground-compass-options" role="menu" aria-label="Compass shows">
      {allowed.length > 1 &&
        compassModes
          .filter(({ id }) => allowed.includes(id))
          .map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="menuitemradio"
              aria-checked={mode === id}
              onClick={() => {
                props.onChoose(id);
                onClose();
              }}
            >
              {label}
            </button>
          ))}
      {props.phone && (
        <MenuAction
          label={
            props.phone.on
              ? "Phone compass: on. Aim by hand instead"
              : "Phone compass: off. Use sensors"
          }
          onPick={then(props.phone.toggle)}
        />
      )}
      {props.onAdjust && <MenuAction label="Adjust heading…" onPick={then(props.onAdjust)} />}
      {props.hasCalibrator && (
        <MenuAction label="Calibrate compass…" dialog onPick={then(props.onCalibrate)} />
      )}
      {mode !== "none" && (
        <MenuAction label="What do the needles mean?" dialog onPick={then(props.onLesson)} />
      )}
    </div>
  );
}

export function CompassMenu({
  mode,
  rules,
  calibrator,
  phone,
  onCalibrating,
  onAdjust,
  onChoose,
}: {
  mode: CompassMode;
  rules: CompassRules;
  /** Told whenever the calibration screen opens or closes, so the scene behind it can rest. */
  onCalibrating?: ((open: boolean) => void) | undefined;
  onAdjust?: (() => void) | undefined;
  /** Offered only where phone motion is available. */
  calibrator?: AimCalibrator | undefined;
  /** The phone-sensor switch: on uses compass and gyro, off aims by hand as on a desktop. */
  phone?: { on: boolean; toggle: () => void } | undefined;
  onChoose: (mode: CompassMode) => void;
}): React.JSX.Element | null {
  const [open, setOpen] = useState(false);
  // A refresh while calibrating reopens it as soon as phone motion is back.
  const [calibrating, setCalibrating] = useState(() => urlCalibrationStep() !== undefined);
  const lesson = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    onCalibrating?.(calibrating);
  }, [calibrating]);
  // Only what the room allows is offered; with both compasses off there is nothing to pick.
  const allowed = allowedCompassModes(rules);
  if (allowed.length === 1 && !calibrator && !phone) return null;
  return (
    <div className="ground-compass-menu">
      {open && (
        <MenuOptions
          mode={mode}
          allowed={allowed}
          phone={phone}
          hasCalibrator={calibrator !== undefined}
          onChoose={onChoose}
          onAdjust={onAdjust}
          onCalibrate={() => {
            setCalibrating(true);
          }}
          onLesson={() => {
            lesson.current?.showModal();
          }}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
      <button
        type="button"
        className="ground-compass-toggle"
        aria-label={`Compass: ${mode}. Change what the compass shows`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setOpen((was) => !was);
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.55"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M15.8 7.6 13.5 13.5 8.2 16.4l2.3-5.9z" />
          {mode === "none" && <path d="M4 4 20 20" />}
        </svg>
      </button>
      <CompassExplainer dialog={lesson} />
      {calibrating && calibrator && (
        <CalibrationDialog
          calibrator={calibrator}
          onClose={() => {
            setCalibrating(false);
          }}
        />
      )}
    </div>
  );
}
