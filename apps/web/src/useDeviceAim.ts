/** A consistent motion permission, sample, and known-bearing calibration flow. */
import { useEffect, useRef, useState } from "react";
import { startTelemetryTiming } from "./telemetry/elapsedTelemetry";
import { notePrivateFailure } from "./telemetry/privateHistory";
import { correctHeading, noHarmonics } from "./compassSwing";
import { correctedPhoneElevation } from "./rangeIntent";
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

const motionPermissionMessage = {
  denied: "Motion permission denied. Use manual aiming.",
  unavailable: "Motion could not be enabled. Use manual aiming.",
};
async function motionPermissionOutcome(
  alreadyReading: boolean,
): Promise<"granted" | "denied" | "unavailable"> {
  try {
    return alreadyReading || (await requestOrientation()) ? "granted" : "denied";
  } catch {
    return "unavailable";
  }
}

export function useDeviceAim(
  onReading: (reading: OrientationReading) => void,
  autoAsk = true,
  recover = false,
  allowed = true,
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

  const optedOut = useRef(storedManualAiming());
  const permissionAttempt = useRef(0);
  const [manual, setManual] = useState(optedOut.current);
  const enableNow = useRef<() => Promise<boolean>>(() => Promise.resolve(false));
  const policy = useRef(allowed);
  policy.current = allowed;
  const listening = allowed && !manual && (enabled || recover) && motionAccess() === "ready";
  const rebind = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    if (allowed) return;
    permissionAttempt.current++;
    liveReading.current = false;
    last.current = undefined;
    setEnabled(false);
    setTracking(false);
    setStatus(noMotionYet);
  }, [allowed]);

  useEffect(() => {
    if (!listening) return;
    let stop: (() => void) | undefined;
    const canRead = (): boolean => policy.current && !document.hidden && !optedOut.current;
    const read: Parameters<typeof listenPhoneMotion>[0] = (event, value) => {
      if (!canRead()) return;
      const now = performance.now();
      if (liveReading.current && last.current && now - last.current.at < 70) return;
      if (!liveReading.current) {
        liveReading.current = true;
        setEnabled(true);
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
        elevation: correctedPhoneElevation(value.elevation, elevationOffset.current),
      });
    };
    const bind = (): void => {
      stop?.();
      stop = listenPhoneMotion(read);
    };
    rebind.current = bind;
    bind();
    return () => {
      rebind.current = undefined;
      stop?.();
    };
  }, [listening]);

  useEffect(() => {
    if (!listening || !recover) return;
    let active = true;
    let renewing = false;
    const reconnect = (): void => {
      rebind.current?.();
      // An existing grant can be refreshed silently. A new grant requires a user gesture,
      // so never do this while handling a tap or treat an unsuccessful refresh as denial.
      if (renewing || (navigator as Partial<Navigator>).userActivation?.isActive) return;
      if (typeof Reflect.get(DeviceOrientationEvent, "requestPermission") !== "function") return;
      renewing = true;
      const previous = last.current;
      void requestOrientation()
        .then((granted) => {
          if (granted && active && !document.hidden && last.current === previous)
            rebind.current?.();
        })
        .catch(() => {})
        .finally(() => {
          renewing = false;
        });
    };
    // A round can become active while focus never changed (lobby or results).
    rebind.current?.();
    const stop = watchPhoneMotion(
      () => last.current?.at,
      reconnect,
      () => {
        liveReading.current = false;
        setTracking(false);
        setStatus(motionInterrupted);
        notePrivateFailure("permission.motion.interrupted");
      },
    );
    return () => {
      active = false;
      stop();
    };
  }, [listening, recover]);

  // On Apple browsers a new permission grant must be requested from a tap.
  useEffect(() => {
    if (!allowed || !autoAsk || motionAccess() !== "ready") return;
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
  }, [allowed, autoAsk]);

  function finishEnabling(): void {
    rebind.current?.();
    setEnabled(true);
    if (!liveReading.current && !recover) setStatus("Waiting for a motion reading…");
  }

  function canRequest(approve?: () => boolean): boolean {
    return policy.current || approve !== undefined;
  }
  function hardwareReady(): boolean {
    const access = motionAccess();
    if (access === "insecure") {
      setStatus(insecureMotionMessage);
      notePrivateFailure("permission.motion.insecure");
    }
    return access === "ready";
  }
  function activeRequest(ticket: number, approve?: () => boolean): boolean {
    return ticket === permissionAttempt.current && canRequest(approve);
  }
  async function enable(alreadyReading = false, approve?: () => boolean): Promise<boolean> {
    if (!canRequest(approve) || !hardwareReady()) return false;
    const attempt = ++permissionAttempt.current;
    optedOut.current = false;
    setManual(false);
    rememberManualAiming(false);
    const timing = startTelemetryTiming("permission.motion");
    const outcome = await motionPermissionOutcome(alreadyReading);
    if (!activeRequest(attempt, approve)) {
      timing?.finish("cancelled");
      return false;
    }
    timing?.finish(outcome);
    if (outcome === "granted") {
      if (approve?.() === false) return false;
      finishEnabling();
      return true;
    }
    notePrivateFailure(`permission.motion.${outcome}`);
    setStatus(motionPermissionMessage[outcome]);
    liveReading.current = false;
    setTracking(false);
    setEnabled(false);
    return false;
  }

  /** Stop using the sensors for now. */
  function disable(): void {
    permissionAttempt.current++;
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
