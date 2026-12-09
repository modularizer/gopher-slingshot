/** Passive sensor test: count usable samples; the last rounded game reading is for display only. */
import { loadCorrection } from "../aimCalibrator";
import { correctHeading } from "../compassSwing";
import { correctedPhoneElevation } from "../rangeIntent";
import type { OrientationReading } from "../controls";
import { listenPhoneMotion, motionSilenceMs } from "../phoneMotionStream";

export function roundedAim(value: OrientationReading): OrientationReading {
  return { heading: Math.round(value.heading) % 360, elevation: Math.round(value.elevation) };
}

function correctedAim(value: OrientationReading): OrientationReading {
  const correction = loadCorrection();
  return roundedAim({
    heading: correctHeading(correction.heading, correction.swing, value.heading),
    elevation: correctedPhoneElevation(value.elevation, correction.elevation),
  });
}

function anyReading(...values: (number | null | undefined)[]): boolean {
  return values.some((value) => typeof value === "number" && Number.isFinite(value));
}

function usableOrientation(event: DeviceOrientationEvent): boolean {
  return anyReading(event.alpha, event.beta, event.gamma);
}

function usableMotion(event: DeviceMotionEvent): boolean {
  const vector = event.accelerationIncludingGravity ?? event.acceleration;
  const rate = event.rotationRate;
  return anyReading(vector?.x, vector?.y, vector?.z, rate?.alpha, rate?.beta, rate?.gamma);
}

function channelStatus(api: unknown, usable: number): string {
  if (typeof api !== "function") return "API unavailable";
  if (usable === 0) return "No usable samples yet";
  return `${usable.toString()} usable samples`;
}

/** Active only while the player is viewing the diagnostics. */
export function watchDiagnosticSensors(target: Window) {
  const view = target as Window & {
    DeviceOrientationEvent?: typeof DeviceOrientationEvent;
    DeviceMotionEvent?: typeof DeviceMotionEvent;
  };
  let orientation = 0;
  let motion = 0;
  let latest: { value: OrientationReading; at: number } | undefined;
  function countOrientation(event: DeviceOrientationEvent): void {
    if (usableOrientation(event)) orientation += 1;
  }
  function countMotion(event: DeviceMotionEvent): void {
    if (usableMotion(event)) motion += 1;
  }
  const stopAim = listenPhoneMotion((_event, reading) => {
    // The game keeps the previous bearing while pointed nearly straight up or down.
    const value =
      latest && Math.abs(reading.elevation) > 80
        ? { ...reading, heading: latest.value.heading }
        : reading;
    latest = { value, at: performance.now() };
  });
  target.addEventListener("deviceorientation", countOrientation);
  target.addEventListener("deviceorientationabsolute", countOrientation);
  target.addEventListener("devicemotion", countMotion);
  return {
    read: () => [
      { label: "Orientation", value: channelStatus(view.DeviceOrientationEvent, orientation) },
      { label: "Motion", value: channelStatus(view.DeviceMotionEvent, motion) },
    ],
    aim() {
      if (!latest || performance.now() - latest.at > motionSilenceMs) return undefined;
      return correctedAim(latest.value);
    },
    close() {
      stopAim();
      target.removeEventListener("deviceorientationabsolute", countOrientation);
      target.removeEventListener("deviceorientation", countOrientation);
      target.removeEventListener("devicemotion", countMotion);
    },
  };
}
