/** A consistent motion permission, sample, and known-bearing calibration flow. */
import { useEffect, useRef, useState } from "react";
import { correctHeading, noHarmonics } from "./compassSwing";
import {
  captureWindow,
  loadCorrection,
  noCorrection,
  saveCorrection,
  type AimCalibrator,
  type Correction,
} from "./aimCalibrator";
import {
  insecureMotionMessage,
  motionAccess,
  readCameraAxis,
  requestOrientation,
  wrapHeading,
  type OrientationReading,
} from "./controls";

import {
  listenPhoneMotion,
  motionInterrupted,
  noMotionYet,
  watchPhoneMotion,
} from "./phoneMotionStream";

const manualKey = "gopher-manual-aiming";

function storedManualAiming(): boolean {
  try {
    return localStorage.getItem(manualKey) === "1";
  } catch {
    return false;
  }
}

function rememberManualAiming(manual: boolean): void {
  try {
    if (manual) localStorage.setItem(manualKey, "1");
    else localStorage.removeItem(manualKey);
  } catch {
    /* Gameplay still works without persistence. */
  }
}

export function useDeviceAim(
  onReading: (reading: OrientationReading) => void,
  autoAsk = true,
  recover = false,
) {
  const [enabled, setEnabled] = useState(false);
  const [tracking, setTracking] = useState(false);
  const liveReading = useRef(false);
  const [status, setStatus] = useState(noMotionYet);
  const [reference, setReference] = useState(0);
  const [correction, setCorrection] = useState(loadCorrection);
  const offset = useRef(correction.heading);
  const swing = useRef(correction.swing);
  const elevationOffset = useRef(correction.elevation);
  const last = useRef<
    | {
        heading: number;
        elevation: number;
        at: number;
        camera: OrientationReading | undefined;
      }
    | undefined
  >(undefined);
  const handler = useRef(onReading);
  handler.current = onReading;

  useEffect(() => {
    if (!enabled) return;
    return listenPhoneMotion((event, value) => {
      const now = performance.now();
      if (last.current && now - last.current.at < 70) return;
      if (!liveReading.current) {
        liveReading.current = true;
        setTracking(true);
        setStatus("Motion aiming active. Calibrate against a known direction for better heading.");
      }
      // Pointing almost straight up or down leaves the heading undefined; keep the last good one.
      const previous = last.current;
      if (previous && Math.abs(value.elevation) > 80) value.heading = previous.heading;
      last.current = { ...value, at: now, camera: readCameraAxis(event) ?? undefined };
      handler.current({
        ...value,
        heading: correctHeading(offset.current, swing.current, value.heading),
        elevation: Math.max(-90, Math.min(90, value.elevation + elevationOffset.current)),
      });
    });
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !recover) return;
    return watchPhoneMotion(
      () => last.current?.at,
      () => {
        liveReading.current = false;
        setTracking(false);
        setStatus(motionInterrupted);
      },
    );
  }, [enabled, recover]);

  // Motion aiming is the default. Android needs no permission, so it starts at once; iOS only
  // allows the permission prompt from a tap, so the first tap anywhere starts it.
  const optedOut = useRef(storedManualAiming());
  // Mirrors `optedOut` for the screen: manual aiming chosen, so the camera still shows.
  const [manual, setManual] = useState(optedOut.current);
  const enableNow = useRef<(alreadyReading?: boolean) => Promise<boolean>>(() =>
    Promise.resolve(false),
  );
  useEffect(() => {
    if (enabled || !recover || optedOut.current || motionAccess() !== "ready") return;
    const stop = listenPhoneMotion(() => {
      stop();
      void enableNow.current(true);
    });
    return stop;
  }, [enabled, recover]);
  useEffect(() => {
    if (!autoAsk || motionAccess() !== "ready") return;
    const start = (): void => {
      if (!optedOut.current) void enableNow.current();
    };
    const ctor = DeviceOrientationEvent as unknown as { requestPermission?: unknown };
    if (typeof ctor.requestPermission !== "function") {
      start();
      return;
    }
    window.addEventListener("pointerdown", start, { once: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", start, { capture: true });
    };
  }, [autoAsk]);

  async function enable(alreadyReading = false): Promise<boolean> {
    optedOut.current = false;
    setManual(false);
    rememberManualAiming(false);
    const access = motionAccess();
    if (access === "insecure") {
      setStatus(insecureMotionMessage);
      return false;
    }
    // A device with no motion sensors has nothing to enable; manual aiming stays in charge.
    if (access === "none") return false;
    try {
      if (alreadyReading || (await requestOrientation())) {
        last.current = undefined;
        liveReading.current = false;
        setTracking(false);
        setEnabled(true);
        setStatus("Waiting for a motion reading…");
        return true;
      } else {
        setStatus("Motion permission denied. Use manual aiming.");
      }
    } catch {
      setStatus("Motion could not be enabled. Use manual aiming.");
    }
    liveReading.current = false;
    setTracking(false);
    setEnabled(false);
    return false;
  }

  /** Stop using the sensors for now. */
  function disable(): void {
    optedOut.current = true;
    setManual(true);
    liveReading.current = false;
    setEnabled(false);
    setTracking(false);
    setStatus("Manual aiming is active.");
  }

  /** The player's choice from the compass menu: no sensors, aim by hand, and remember it. */
  function turnOff(): void {
    rememberManualAiming(true);
    disable();
  }

  enableNow.current = enable;

  function calibrate(): void {
    const sample = last.current;
    if (!enabled || !sample || performance.now() - sample.at > 3000) {
      setStatus("Enable motion and move the phone slightly to get a fresh reading.");
      return;
    }
    offset.current = wrapHeading(reference - sample.heading);
    handler.current({
      heading: wrapHeading(reference),
      elevation: sample.elevation,
    });
    setStatus("Heading aligned to your reference. Recheck if it drifts.");
  }

  const calibrator: AimCalibrator = {
    peek: () => {
      const sample = last.current;
      return sample && performance.now() - sample.at < 1000 ? sample : undefined;
    },
    capture: (axis) => captureWindow(calibrator.peek, axis),
    correction,
    apply: (next: Correction) => {
      offset.current = next.heading;
      swing.current = next.swing;
      elevationOffset.current = next.elevation;
      saveCorrection(next);
      setCorrection(next);
      setStatus("Compass calibrated. Recalibrate if it drifts.");
    },
    clear: () => {
      offset.current = 0;
      swing.current = noHarmonics;
      elevationOffset.current = 0;
      saveCorrection(noCorrection);
      setCorrection(noCorrection);
    },
  };

  return {
    calibrator,
    manual,
    turnOff,
    enabled,
    tracking,
    status,
    reference,
    setReference,
    enable,
    disable,
    calibrate,
  };
}
